import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AIService } from '../../../ai/ai-service';
import { createAIConfig } from '../../../ai/config';
import { dropPiece, isBoardFull } from '../../../engine/board';
import { checkWinner } from '../../../engine/rules';
import { useGameState } from '../../../hooks/useGameState';
import type { AIBattleMoveRecord, AIBattleMatchReport } from '../../../lib/export-report';
import { downloadBlob, formatReportJSON, getEnvironmentMetadata } from '../../../lib/export-report';
import { AICancelledError, type AIConfig, type AIResult } from '../../../types/ai';
import type { Player } from '../../../types/game';

export type BattleSpeed = 'slow' | 'normal' | 'fast' | 'instant';
export type BattleStatus = 'idle' | 'running' | 'paused' | 'completed';

export const BATTLE_SPEED_DELAYS: Record<BattleSpeed, number> = {
  slow: 1200,
  normal: 600,
  fast: 250,
  instant: 0,
};

export interface PlayerBattleStats {
  moves: number;
  totalTimeMs: number;
  totalNodesExplored: number;
  totalNodesPruned: number | null;
  transpositionHits: number | null;
  lastResult: AIResult | null;
}

export interface AIBattleServices {
  aiService?: AIService;
}

export interface HeldMove {
  col: number;
  result: AIResult;
  player: Player;
}

function createInitialStats(): Record<Player, PlayerBattleStats> {
  return {
    1: {
      moves: 0,
      totalTimeMs: 0,
      totalNodesExplored: 0,
      totalNodesPruned: null,
      transpositionHits: null,
      lastResult: null,
    },
    2: {
      moves: 0,
      totalTimeMs: 0,
      totalNodesExplored: 0,
      totalNodesPruned: null,
      transpositionHits: null,
      lastResult: null,
    },
  };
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

export function useAIBattle(services?: AIBattleServices) {
  const { state, lastMove, startingPlayer, dropInColumn, restartGame, rematchGame } =
    useGameState();

  const [player1Config, setPlayer1Config] = useState<AIConfig>(() =>
    createAIConfig({
      algorithm: 'alpha-beta',
      maxDepth: 4,
      moveOrdering: true,
      useTranspositionTable: false,
      personality: 'balanced',
    })
  );

  const [player2Config, setPlayer2Config] = useState<AIConfig>(() =>
    createAIConfig({
      algorithm: 'greedy',
      maxDepth: 1,
      blunderRate: 0,
      personality: 'balanced',
    })
  );

  const [battleStatus, setBattleStatus] = useState<BattleStatus>('idle');
  const [speed, setSpeed] = useState<BattleSpeed>('normal');
  const [heldResult, setHeldResult] = useState<HeldMove | null>(null);
  const [stats, setStats] = useState<Record<Player, PlayerBattleStats>>(createInitialStats);
  const [moveHistory, setMoveHistory] = useState<AIBattleMoveRecord[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [thinkingStore] = useState(createThinkingStore);
  const isThinking = useSyncExternalStore(thinkingStore.subscribe, thinkingStore.getSnapshot);

  const aiServiceRef = useRef<AIService>(services?.aiService ?? new AIService());
  const ownsServiceRef = useRef(!services?.aiService);

  const matchEpochRef = useRef(0);
  const inFlightTurnKeyRef = useRef<string | null>(null);
  const stepTimerRef = useRef<number | undefined>(undefined);
  const singleStepRef = useRef(false);
  const executeTurnRef = useRef<() => void>(() => {});

  // Synchronized refs for fresh closures (updated in useEffect to avoid render-time ref mutations)
  const battleStatusRef = useRef(battleStatus);
  const heldResultRef = useRef(heldResult);
  const speedRef = useRef(speed);
  const p1ConfigRef = useRef(player1Config);
  const p2ConfigRef = useRef(player2Config);
  const latestStateRef = useRef(state);

  useEffect(() => {
    battleStatusRef.current = battleStatus;
    heldResultRef.current = heldResult;
    speedRef.current = speed;
    p1ConfigRef.current = player1Config;
    p2ConfigRef.current = player2Config;
    latestStateRef.current = state;
  }, [battleStatus, heldResult, speed, player1Config, player2Config, state]);

  // Cleanup on unmount
  useEffect(() => {
    const svc = aiServiceRef.current;
    const owns = ownsServiceRef.current;

    return () => {
      matchEpochRef.current += 1;
      inFlightTurnKeyRef.current = null;
      if (stepTimerRef.current !== undefined) {
        clearTimeout(stepTimerRef.current);
      }
      thinkingStore.setActive(false);
      if (owns) {
        svc.terminate();
      } else {
        svc.cancelAll();
      }
    };
  }, [thinkingStore]);

  // Synchronize game completion
  useEffect(() => {
    if (state.status === 'won' || state.status === 'draw') {
      if (battleStatusRef.current !== 'completed' && battleStatusRef.current !== 'idle') {
        setBattleStatus('completed');
        thinkingStore.setActive(false);
        inFlightTurnKeyRef.current = null;
        if (stepTimerRef.current !== undefined) {
          clearTimeout(stepTimerRef.current);
          stepTimerRef.current = undefined;
        }
      }
    }
  }, [state.status, thinkingStore]);

  // Helper to record a played move's stats & history
  const recordMove = useCallback((player: Player, col: number, result: AIResult) => {
    const config = player === 1 ? p1ConfigRef.current : p2ConfigRef.current;

    setStats((prev) => {
      const pStats = prev[player];
      const newMoves = pStats.moves + 1;
      const newTotalTime = pStats.totalTimeMs + result.stats.executionTimeMs;
      const newTotalNodes = pStats.totalNodesExplored + result.stats.nodesExplored;

      let newPruned: number | null = null;
      if (config.algorithm === 'alpha-beta' || config.algorithm === 'iterative-deepening') {
        newPruned = (pStats.totalNodesPruned ?? 0) + (result.stats.nodesPruned ?? 0);
      }

      let newTTHits: number | null = null;
      if (config.useTranspositionTable) {
        newTTHits = (pStats.transpositionHits ?? 0) + (result.stats.transpositionHits ?? 0);
      }

      return {
        ...prev,
        [player]: {
          moves: newMoves,
          totalTimeMs: newTotalTime,
          totalNodesExplored: newTotalNodes,
          totalNodesPruned: newPruned,
          transpositionHits: newTTHits,
          lastResult: result,
        },
      };
    });

    setMoveHistory((prev) => [
      ...prev,
      {
        moveNumber: prev.length + 1,
        player,
        col,
        timeMs: result.stats.executionTimeMs,
        nodesExplored: result.stats.nodesExplored,
        depthReached:
          config.algorithm === 'random'
            ? null
            : result.stats.depthReached,
      },
    ]);
  }, []);

  // Primary turn trigger execution
  const executeTurn = useCallback(() => {
    const currentState = latestStateRef.current;
    if (currentState.status !== 'playing') {
      return;
    }

    const epoch = matchEpochRef.current;
    const player = currentState.currentPlayer;
    const turnKey = `${epoch}:${currentState.moveCount}:${player}`;

    if (inFlightTurnKeyRef.current === turnKey) {
      return;
    }
    inFlightTurnKeyRef.current = turnKey;

    const config = player === 1 ? p1ConfigRef.current : p2ConfigRef.current;
    thinkingStore.setActive(true);
    setError(null);

    aiServiceRef.current
      .requestMove(currentState.board, player, config)
      .then((result) => {
        if (epoch !== matchEpochRef.current) return;
        thinkingStore.setActive(false);
        inFlightTurnKeyRef.current = null;

        const currentStatus = battleStatusRef.current;
        const wasSingleStep = singleStepRef.current;
        singleStepRef.current = false;

        if (currentStatus === 'paused') {
          // Pause occurred while search was in-flight -> hold the result
          const held = {
            col: result.column,
            result,
            player,
          };
          setHeldResult(held);
          heldResultRef.current = held;
          return;
        }

        // Apply move
        const drop = dropPiece(currentState.board, result.column, player);
        dropInColumn(result.column);
        recordMove(player, result.column, result);

        if (drop && (checkWinner(drop.board) !== null || isBoardFull(drop.board))) {
          setBattleStatus('completed');
          battleStatusRef.current = 'completed';
          return;
        }

        if (wasSingleStep) {
          // If this was a single-step execution, stay in paused state
          setBattleStatus('paused');
          battleStatusRef.current = 'paused';
          return;
        }

        // Check if game continues
        if (battleStatusRef.current === 'running') {
          const delay = BATTLE_SPEED_DELAYS[speedRef.current];
          if (stepTimerRef.current !== undefined) {
            clearTimeout(stepTimerRef.current);
          }

          if (delay > 0) {
            stepTimerRef.current = window.setTimeout(() => {
              if (epoch === matchEpochRef.current && battleStatusRef.current === 'running') {
                executeTurnRef.current();
              }
            }, delay);
          } else {
            // Instant speed
            stepTimerRef.current = window.setTimeout(() => {
              if (epoch === matchEpochRef.current && battleStatusRef.current === 'running') {
                executeTurnRef.current();
              }
            }, 0);
          }
        }
      })
      .catch((err) => {
        if (epoch !== matchEpochRef.current) return;
        thinkingStore.setActive(false);
        inFlightTurnKeyRef.current = null;
        singleStepRef.current = false;

        if (err instanceof AICancelledError) {
          return;
        }

        setError(err instanceof Error ? err.message : 'AI engine error during match');
        setBattleStatus('paused');
        battleStatusRef.current = 'paused';
      });
  }, [dropInColumn, recordMove, thinkingStore]);

  useEffect(() => {
    executeTurnRef.current = executeTurn;
  }, [executeTurn]);

  // Change starting player (only allowed when idle before match starts)
  const changeStartingPlayer = useCallback(
    (player: Player) => {
      if (battleStatusRef.current !== 'idle') return;
      restartGame(player);
      setHeldResult(null);
      heldResultRef.current = null;
      setStats(createInitialStats());
      setMoveHistory([]);
      setError(null);
    },
    [restartGame]
  );

  // Rematch: alternates starting player from completed match and resets for new battle
  const rematch = useCallback(() => {
    matchEpochRef.current += 1;
    aiServiceRef.current.cancelAll();
    if (stepTimerRef.current !== undefined) {
      clearTimeout(stepTimerRef.current);
      stepTimerRef.current = undefined;
    }
    inFlightTurnKeyRef.current = null;
    singleStepRef.current = false;
    thinkingStore.setActive(false);
    setHeldResult(null);
    heldResultRef.current = null;
    setStats(createInitialStats());
    setMoveHistory([]);
    setError(null);
    rematchGame();
    setBattleStatus('idle');
    battleStatusRef.current = 'idle';
  }, [rematchGame, thinkingStore]);

  // Start match
  const start = useCallback(() => {
    if (state.status === 'won' || state.status === 'draw') {
      rematch();
      setBattleStatus('running');
      battleStatusRef.current = 'running';
      executeTurn();
      return;
    }
    setBattleStatus('running');
    battleStatusRef.current = 'running';
    setError(null);
    singleStepRef.current = false;
    executeTurn();
  }, [executeTurn, rematch, state.status]);

  // Pause match
  const pause = useCallback(() => {
    if (battleStatusRef.current !== 'running') return;
    setBattleStatus('paused');
    battleStatusRef.current = 'paused';
    if (stepTimerRef.current !== undefined) {
      clearTimeout(stepTimerRef.current);
      stepTimerRef.current = undefined;
    }
  }, []);

  // Resume match
  const resume = useCallback(() => {
    if (battleStatusRef.current !== 'paused') return;
    setBattleStatus('running');
    battleStatusRef.current = 'running';
    setError(null);
    singleStepRef.current = false;

    const held = heldResultRef.current;
    if (held) {
      // Apply held move
      setHeldResult(null);
      heldResultRef.current = null;
      const drop = dropPiece(latestStateRef.current.board, held.col, held.player);
      dropInColumn(held.col);
      recordMove(held.player, held.col, held.result);

      if (drop && (checkWinner(drop.board) !== null || isBoardFull(drop.board))) {
        setBattleStatus('completed');
        battleStatusRef.current = 'completed';
        return;
      }

      // Check if board continues and schedule next turn
      const delay = BATTLE_SPEED_DELAYS[speedRef.current];
      const epoch = matchEpochRef.current;
      if (stepTimerRef.current !== undefined) {
        clearTimeout(stepTimerRef.current);
      }
      stepTimerRef.current = window.setTimeout(() => {
        if (epoch === matchEpochRef.current && battleStatusRef.current === 'running') {
          executeTurnRef.current();
        }
      }, delay);
    } else {
      executeTurn();
    }
  }, [dropInColumn, executeTurn, recordMove]);

  // Step (executes exactly one move and returns to/stays in paused)
  const step = useCallback(() => {
    if (state.status !== 'playing') return;

    setError(null);
    const held = heldResultRef.current;
    if (held) {
      // Apply held move and remain paused
      setHeldResult(null);
      heldResultRef.current = null;
      const drop = dropPiece(latestStateRef.current.board, held.col, held.player);
      dropInColumn(held.col);
      recordMove(held.player, held.col, held.result);

      if (drop && (checkWinner(drop.board) !== null || isBoardFull(drop.board))) {
        setBattleStatus('completed');
        battleStatusRef.current = 'completed';
      } else {
        setBattleStatus('paused');
        battleStatusRef.current = 'paused';
      }
    } else {
      setBattleStatus('paused');
      battleStatusRef.current = 'paused';
      singleStepRef.current = true;
      executeTurn();
    }
  }, [dropInColumn, executeTurn, recordMove, state.status]);

  // Reset match
  const reset = useCallback(() => {
    matchEpochRef.current += 1;
    aiServiceRef.current.cancelAll();
    if (stepTimerRef.current !== undefined) {
      clearTimeout(stepTimerRef.current);
      stepTimerRef.current = undefined;
    }
    inFlightTurnKeyRef.current = null;
    singleStepRef.current = false;
    thinkingStore.setActive(false);
    setHeldResult(null);
    setStats(createInitialStats());
    setMoveHistory([]);
    setError(null);
    restartGame();
    setBattleStatus('idle');
  }, [restartGame, thinkingStore]);

  // Automatic pause on tab visibility change
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden && battleStatusRef.current === 'running') {
        pause();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [pause]);

  // Export match report JSON
  const exportMatchJSON = useCallback(() => {
    const report: AIBattleMatchReport = {
      exportedAt: new Date().toISOString(),
      environment: getEnvironmentMetadata(),
      match: {
        player1Config,
        player2Config,
        winner: state.winner?.winner ?? (state.status === 'draw' ? 'draw' : null),
        moveCount: state.moveCount,
        moveHistory,
      },
    };

    const json = formatReportJSON(report);
    downloadBlob(
      json,
      `connect4-ai-battle-${Date.now()}.json`,
      'application/json;charset=utf-8'
    );
  }, [moveHistory, player1Config, player2Config, state.moveCount, state.status, state.winner]);

  const canEditConfig = battleStatus === 'idle';

  return {
    state,
    lastMove,
    player1Config,
    player2Config,
    setPlayer1Config,
    setPlayer2Config,
    battleStatus,
    speed,
    setSpeed,
    heldResult,
    stats,
    moveHistory,
    error,
    isThinking,
    canEditConfig,
    startingPlayer,
    changeStartingPlayer,
    rematch,
    start,
    pause,
    resume,
    step,
    reset,
    exportMatchJSON,
  };
}
