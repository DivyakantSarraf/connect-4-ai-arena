import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AIService } from '../../../ai/ai-service';
import {
  DIFFICULTY_PRESETS,
  HINT_CONFIG,
  type DifficultyLevel,
} from '../../../ai/difficulty';
import { useGameState } from '../../../hooks/useGameState';
import { AICancelledError, type AIResult } from '../../../types/ai';
import type { Player } from '../../../types/game';

export const HUMAN_PLAYER: Player = 1;
export const AI_PLAYER: Player = 2;
export const DEFAULT_MIN_AI_THINKING_MS = 450;

export interface SinglePlayerServices {
  moveService?: AIService;
  hintService?: AIService;
  minThinkingMs?: number;
}

function createThinkingStore() {
  let active = false;
  const listeners = new Set<() => void>();
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot() {
      return active;
    },
    setActive(next: boolean) {
      if (active === next) return;
      active = next;
      for (const listener of listeners) {
        listener();
      }
    },
  };
}

/**
 * Coordinates a local GameProvider instance with two isolated AIService instances:
 * one for AI turn execution and one for optional human hints.
 */
export function useSinglePlayerGame(services?: SinglePlayerServices) {
  const { state, lastMove, startingPlayer, dropInColumn, restartGame, rematchGame } =
    useGameState();

  const [difficulty, setDifficulty] = useState<DifficultyLevel>('medium');
  const [retryToken, setRetryToken] = useState(0);
  const [isHintLoading, setIsHintLoading] = useState(false);
  const [lastAIResult, setLastAIResult] = useState<AIResult | null>(null);
  const [hintResult, setHintResult] = useState<AIResult | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const latestStateRef = useRef(state);
  useEffect(() => {
    latestStateRef.current = state;
  }, [state]);

  const gameEpochRef = useRef(0);
  const hintEpochRef = useRef(0);
  const inFlightTurnKeyRef = useRef<string | null>(null);

  const [thinkingStore] = useState(createThinkingStore);
  const isAIThinking = useSyncExternalStore(
    thinkingStore.subscribe,
    thinkingStore.getSnapshot
  );

  const moveServiceRef = useRef<AIService>(services?.moveService ?? new AIService());
  const hintServiceRef = useRef<AIService>(services?.hintService ?? new AIService());
  const ownsServicesRef = useRef(!services?.moveService && !services?.hintService);
  const minThinkingMs = services?.minThinkingMs ?? DEFAULT_MIN_AI_THINKING_MS;

  const isAITurn = state.status === 'playing' && state.currentPlayer === AI_PLAYER;

  // Terminate owned workers on unmount
  useEffect(() => {
    const moveSvc = moveServiceRef.current;
    const hintSvc = hintServiceRef.current;
    const owns = ownsServicesRef.current;

    return () => {
      gameEpochRef.current += 1;
      hintEpochRef.current += 1;
      inFlightTurnKeyRef.current = null;
      thinkingStore.setActive(false);
      if (owns) {
        moveSvc.terminate();
        hintSvc.terminate();
      } else {
        moveSvc.cancelAll();
        hintSvc.cancelAll();
      }
    };
  }, [thinkingStore]);

  // Automatically trigger AI turn when it is AI_PLAYER's turn and no error is blocking
  useEffect(() => {
    if (
      state.status !== 'playing' ||
      state.currentPlayer !== AI_PLAYER ||
      aiError !== null
    ) {
      return;
    }

    const epoch = gameEpochRef.current;
    const turnKey = `${epoch}:${state.moveCount}:${difficulty}:${retryToken}`;
    if (inFlightTurnKeyRef.current === turnKey) {
      return;
    }

    inFlightTurnKeyRef.current = turnKey;
    const preset = DIFFICULTY_PRESETS[difficulty];
    const moveSvc = moveServiceRef.current;
    const startedAt = performance.now();
    let delayTimer: number | undefined;
    let cancelled = false;

    thinkingStore.setActive(true);

    moveSvc
      .requestMove(state.board, AI_PLAYER, preset.config)
      .then((result) => {
        if (cancelled || epoch !== gameEpochRef.current) return;

        const elapsed = performance.now() - startedAt;
        const remainingDelay = Math.max(0, minThinkingMs - elapsed);

        const applyMove = () => {
          if (cancelled || epoch !== gameEpochRef.current) return;
          inFlightTurnKeyRef.current = null;
          thinkingStore.setActive(false);
          setLastAIResult(result);
          setAiError(null);
          dropInColumn(result.column);
        };

        if (remainingDelay > 0) {
          delayTimer = window.setTimeout(applyMove, remainingDelay);
        } else {
          applyMove();
        }
      })
      .catch((err: unknown) => {
        if (cancelled || err instanceof AICancelledError || epoch !== gameEpochRef.current) {
          return;
        }
        inFlightTurnKeyRef.current = null;
        thinkingStore.setActive(false);
        setAiError(err instanceof Error ? err.message : 'AI move calculation failed');
      });

    return () => {
      cancelled = true;
      if (delayTimer !== undefined) {
        window.clearTimeout(delayTimer);
      }
      // Under React StrictMode or dependency change, cancel the superseded in-flight request
      // and clear inFlightTurnKeyRef so the remounted effect can re-submit cleanly.
      if (inFlightTurnKeyRef.current === turnKey) {
        inFlightTurnKeyRef.current = null;
        thinkingStore.setActive(false);
        moveSvc.cancelAll();
      }
    };
  }, [
    aiError,
    difficulty,
    dropInColumn,
    minThinkingMs,
    retryToken,
    state.board,
    state.currentPlayer,
    state.moveCount,
    state.status,
    thinkingStore,
  ]);

  const canHumanMove =
    state.status === 'playing' &&
    state.currentPlayer === HUMAN_PLAYER &&
    !isAIThinking;

  const handleHumanMove = useCallback(
    (col: number): boolean => {
      if (!canHumanMove) return false;
      hintEpochRef.current += 1;
      hintServiceRef.current.cancelAll();
      setIsHintLoading(false);
      setHintResult(null);
      setAiError(null);
      return dropInColumn(col);
    },
    [canHumanMove, dropInColumn]
  );

  const requestHint = useCallback(() => {
    if (!canHumanMove || isHintLoading) return;

    hintEpochRef.current += 1;
    const capturedHintEpoch = hintEpochRef.current;
    const capturedGameEpoch = gameEpochRef.current;
    const capturedMoveCount = latestStateRef.current.moveCount;

    hintServiceRef.current.cancelAll();
    setIsHintLoading(true);

    hintServiceRef.current
      .requestMove(latestStateRef.current.board, HUMAN_PLAYER, HINT_CONFIG)
      .then((result) => {
        const current = latestStateRef.current;
        if (
          capturedHintEpoch !== hintEpochRef.current ||
          capturedGameEpoch !== gameEpochRef.current ||
          current.moveCount !== capturedMoveCount ||
          current.status !== 'playing' ||
          current.currentPlayer !== HUMAN_PLAYER
        ) {
          return;
        }
        setHintResult(result);
        setIsHintLoading(false);
      })
      .catch((err: unknown) => {
        if (
          err instanceof AICancelledError ||
          capturedHintEpoch !== hintEpochRef.current ||
          capturedGameEpoch !== gameEpochRef.current
        ) {
          return;
        }
        setIsHintLoading(false);
        setAiError(err instanceof Error ? err.message : 'Hint calculation failed');
      });
  }, [canHumanMove, isHintLoading]);

  const changeDifficulty = useCallback(
    (next: DifficultyLevel) => {
      gameEpochRef.current += 1;
      inFlightTurnKeyRef.current = null;
      thinkingStore.setActive(false);
      moveServiceRef.current.cancelAll();
      setAiError(null);
      setDifficulty(next);
    },
    [thinkingStore]
  );

  const retryAI = useCallback(() => {
    if (
      latestStateRef.current.status !== 'playing' ||
      latestStateRef.current.currentPlayer !== AI_PLAYER
    ) {
      return;
    }
    inFlightTurnKeyRef.current = null;
    setAiError(null);
    setRetryToken((prev) => prev + 1);
  }, []);

  const resetSessionState = useCallback(() => {
    gameEpochRef.current += 1;
    hintEpochRef.current += 1;
    inFlightTurnKeyRef.current = null;
    thinkingStore.setActive(false);
    moveServiceRef.current.cancelAll();
    hintServiceRef.current.cancelAll();
    setIsHintLoading(false);
    setLastAIResult(null);
    setHintResult(null);
    setAiError(null);
  }, [thinkingStore]);

  const restart = useCallback(() => {
    resetSessionState();
    restartGame();
  }, [resetSessionState, restartGame]);

  const rematch = useCallback(() => {
    resetSessionState();
    rematchGame();
  }, [rematchGame, resetSessionState]);

  return {
    state,
    lastMove,
    startingPlayer,
    difficulty,
    isAITurn,
    isAIThinking,
    isHintLoading,
    canHumanMove,
    lastAIResult,
    hintResult,
    aiError,
    handleHumanMove,
    requestHint,
    changeDifficulty,
    retryAI,
    restart,
    rematch,
  };
}
