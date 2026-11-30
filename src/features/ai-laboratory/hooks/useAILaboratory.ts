import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AIService } from '../../../ai/ai-service';
import { BENCHMARK_POSITIONS, reconstructBoardFromMoves } from '../../../ai/benchmark';
import { createAIConfig } from '../../../ai/config';
import { cloneBoard, createBoard, dropPiece, isBoardFull } from '../../../engine/board';
import { checkWinner } from '../../../engine/rules';
import { BOARD_COLS } from '../../../lib/constants';
import {
  downloadBlob,
  formatLaboratoryCSV,
  formatReportJSON,
  getEnvironmentMetadata,
  type IndividualRunMetrics,
  type LaboratoryExperimentReport,
  type LaboratoryExperimentRow,
  type RepetitionOrderRecord,
} from '../../../lib/export-report';
import { AICancelledError, type AIConfig, type AIResult } from '../../../types/ai';
import type { Board, Player } from '../../../types/game';

export const REPETITION_OPTIONS = [1, 3, 5, 10] as const;
export type RepetitionCount = (typeof REPETITION_OPTIONS)[number];

export const MIN_LAB_CONFIGS = 2;
export const MAX_LAB_CONFIGS = 4;
export const LAB_WARMUP_RUNS = 1;

export interface LabExperimentConfig {
  id: string;
  name: string;
  config: AIConfig;
}

export interface LabProgress {
  phase: 'warmup' | 'measured';
  currentStep: number;
  totalSteps: number;
  currentConfigId: string;
  currentRepetition?: number;
}

export interface AILaboratoryServices {
  aiService?: AIService;
}

/**
 * Normalizes raw `AIResult` metrics into `IndividualRunMetrics`,
 * strictly preserving `null` for inapplicable metrics (`N/A`) and keeping genuine `0` values.
 */
export function normalizeRunMetrics(
  config: AIConfig,
  result: AIResult,
  repetition: number
): IndividualRunMetrics {
  const supportsPruning =
    config.algorithm === 'alpha-beta' || config.algorithm === 'iterative-deepening';
  const supportsDepth = config.algorithm !== 'random';
  const usesTT = supportsPruning && config.useTranspositionTable === true;

  return {
    repetition,
    executionTimeMs: result.stats.executionTimeMs,
    nodesExplored: result.stats.nodesExplored,
    nodesPruned: supportsPruning ? result.stats.nodesPruned : null,
    depthReached: supportsDepth ? result.stats.depthReached : null,
    transpositionHits: usesTT ? (result.stats.transpositionHits ?? 0) : null,
    evaluationScore: result.score,
    selectedColumn: result.column,
    topMoves: result.stats.topMoves.length > 0 ? [...result.stats.topMoves] : [],
  };
}

/**
 * Aggregates all measured `IndividualRunMetrics` for one configuration.
 * - `medianTimeMs` is the mathematical median (average of two middle values when `n` is even).
 * - The representative run is `sorted[Math.floor(n / 2)]` (exact median for odd `n`,
 *   or upper-middle run for even `n`, explicitly tagged via `representativeRunType`).
 */
export function aggregateConfigRuns(
  entry: LabExperimentConfig,
  runs: IndividualRunMetrics[]
): LaboratoryExperimentRow {
  if (runs.length === 0) {
    throw new Error(`Cannot aggregate zero runs for configuration ${entry.id}`);
  }

  const sorted = [...runs].sort((a, b) =>
    a.executionTimeMs !== b.executionTimeMs
      ? a.executionTimeMs - b.executionTimeMs
      : a.repetition - b.repetition
  );

  const n = sorted.length;
  const isEven = n % 2 === 0;
  const upperMidIndex = Math.floor(n / 2);

  const medianTimeMs = isEven
    ? (sorted[upperMidIndex - 1].executionTimeMs + sorted[upperMidIndex].executionTimeMs) / 2
    : sorted[upperMidIndex].executionTimeMs;

  const representativeRun = sorted[upperMidIndex];

  return {
    configId: entry.id,
    configName: entry.name,
    config: entry.config,
    representativeRunRepetition: representativeRun.repetition,
    representativeRunType: isEven ? 'upper-middle' : 'exact-median',
    selectedColumn: representativeRun.selectedColumn,
    evaluationScore: representativeRun.evaluationScore,
    nodesExplored: representativeRun.nodesExplored,
    nodesPruned: representativeRun.nodesPruned,
    depthReached: representativeRun.depthReached,
    transpositionHits: representativeRun.transpositionHits,
    individualRuns: [...runs],
    individualRunsMs: runs.map((r) => r.executionTimeMs),
    medianTimeMs,
    minTimeMs: sorted[0].executionTimeMs,
    maxTimeMs: sorted[n - 1].executionTimeMs,
    topMoves: [...representativeRun.topMoves],
  };
}

/**
 * Builds deterministic warm-up and rotated repetition execution schedules
 * using stable configuration IDs (`C1`, `C2`, ...).
 */
export function buildRotatedExecutionPlan(
  configs: readonly LabExperimentConfig[],
  repetitions: RepetitionCount
): {
  warmupOrder: string[];
  repetitionOrders: RepetitionOrderRecord[];
  repetitionIndices: number[][];
} {
  const k = configs.length;
  const warmupOrder = configs.map((c) => c.id);
  const repetitionOrders: RepetitionOrderRecord[] = [];
  const repetitionIndices: number[][] = [];

  for (let r = 0; r < repetitions; r++) {
    const indices: number[] = [];
    const orderIds: string[] = [];
    for (let j = 0; j < k; j++) {
      const idx = (j + r) % k;
      indices.push(idx);
      orderIds.push(configs[idx].id);
    }
    repetitionIndices.push(indices);
    repetitionOrders.push({
      repetition: r + 1,
      order: orderIds,
    });
  }

  return { warmupOrder, repetitionOrders, repetitionIndices };
}

/**
 * Parses a human-readable 1-based (`1-7`) move sequence into 0-based column indices
 * and validates legality on a fresh board, including rejecting moves after a terminal position.
 */
export function parseMoveSequenceInput(rawInput: string): {
  moves: number[];
  board: Board;
  nextPlayer: Player;
} {
  const trimmed = rawInput.trim();
  if (trimmed === '') {
    return { moves: [], board: createBoard(), nextPlayer: 1 };
  }

  const tokens = trimmed.split(/[\s,;]+/).filter(Boolean);
  const moves: number[] = [];
  let board = createBoard();
  let player: Player = 1;

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (!/^\d+$/.test(token)) {
      throw new Error(`Invalid column "${token}". Enter column numbers 1–${BOARD_COLS}.`);
    }
    const oneBased = Number(token);
    if (oneBased < 1 || oneBased > BOARD_COLS) {
      throw new Error(`Column ${oneBased} is out of range. Use columns 1–${BOARD_COLS}.`);
    }

    if (checkWinner(board) !== null || isBoardFull(board)) {
      throw new Error(
        `Cannot apply move #${i + 1} (column ${oneBased}): the game already reached a terminal position.`
      );
    }

    const col = oneBased - 1;
    const drop = dropPiece(board, col, player);
    if (!drop) {
      throw new Error(`Illegal move #${i + 1}: column ${oneBased} is full.`);
    }

    moves.push(col);
    board = drop.board;
    player = player === 1 ? 2 : 1;
  }

  return { moves, board, nextPlayer: player };
}

function createDefaultConfigs(): LabExperimentConfig[] {
  return [
    {
      id: 'C1',
      name: 'Greedy (1-Ply)',
      config: createAIConfig({
        algorithm: 'greedy',
        maxDepth: 1,
        moveOrdering: true,
        personality: 'balanced',
      }),
    },
    {
      id: 'C2',
      name: 'Minimax (Depth 4)',
      config: createAIConfig({
        algorithm: 'minimax',
        maxDepth: 4,
        moveOrdering: false,
        personality: 'balanced',
      }),
    },
    {
      id: 'C3',
      name: 'Alpha-Beta (Depth 4)',
      config: createAIConfig({
        algorithm: 'alpha-beta',
        maxDepth: 4,
        moveOrdering: true,
        useTranspositionTable: false,
        personality: 'balanced',
      }),
    },
  ];
}

export function useAILaboratory(services?: AILaboratoryServices) {
  const defaultPreset = BENCHMARK_POSITIONS[1]; // B02: Early center exchange

  const [positionId, setPositionId] = useState<string>(defaultPreset.id);
  const [positionName, setPositionName] = useState<string>(defaultPreset.name);
  const [moves, setMoves] = useState<number[]>(() => [...defaultPreset.moves]);
  const [positionError, setPositionError] = useState<string | null>(null);

  const [configs, setConfigs] = useState<LabExperimentConfig[]>(createDefaultConfigs);
  const [repetitions, setRepetitions] = useState<RepetitionCount>(3);
  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState<LabProgress | null>(null);
  const [report, setReport] = useState<LaboratoryExperimentReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const nextConfigSeqRef = useRef(4);
  const experimentEpochRef = useRef(0);
  const aiServiceRef = useRef<AIService>(services?.aiService ?? new AIService());
  const ownsServiceRef = useRef(!services?.aiService);

  const boardState = useMemo(() => {
    const { board, nextPlayer } = reconstructBoardFromMoves(moves);
    const winner = checkWinner(board);
    const full = isBoardFull(board);
    return {
      board,
      sideToMove: nextPlayer,
      winner,
      isFull: full,
      isTerminal: winner !== null || full,
    };
  }, [moves]);

  // Cleanup owned worker or cancel active requests on unmount
  useEffect(() => {
    const svc = aiServiceRef.current;
    const owns = ownsServiceRef.current;
    return () => {
      experimentEpochRef.current += 1;
      if (owns) {
        svc.terminate();
      } else {
        svc.cancelAll();
      }
    };
  }, []);

  const selectPreset = useCallback(
    (presetId: string) => {
      if (isRunning) return;
      const preset = BENCHMARK_POSITIONS.find((p) => p.id === presetId);
      if (!preset) return;
      setPositionId(preset.id);
      setPositionName(preset.name);
      setMoves([...preset.moves]);
      setPositionError(null);
      setError(null);
    },
    [isRunning]
  );

  const dropBoardColumn = useCallback(
    (col: number) => {
      if (isRunning || boardState.isTerminal) return;
      if (col < 0 || col >= BOARD_COLS || boardState.board[0][col] !== 0) {
        return;
      }
      setPositionId('custom');
      setPositionName('Custom Position');
      setMoves((prev) => [...prev, col]);
      setPositionError(null);
      setError(null);
    },
    [boardState.board, boardState.isTerminal, isRunning]
  );

  const undoLastMove = useCallback(() => {
    if (isRunning) return;
    setMoves((prev) => {
      if (prev.length === 0) return prev;
      return prev.slice(0, -1);
    });
    setPositionId('custom');
    setPositionName('Custom Position');
    setPositionError(null);
  }, [isRunning]);

  const clearBoard = useCallback(() => {
    if (isRunning) return;
    setPositionId('custom');
    setPositionName('Custom Empty Board');
    setMoves([]);
    setPositionError(null);
    setError(null);
  }, [isRunning]);

  const applyMoveSequence = useCallback(
    (rawInput: string): boolean => {
      if (isRunning) return false;
      try {
        const parsed = parseMoveSequenceInput(rawInput);
        setPositionId('custom');
        setPositionName('Custom Move Sequence');
        setMoves(parsed.moves);
        setPositionError(null);
        setError(null);
        return true;
      } catch (err) {
        setPositionError(err instanceof Error ? err.message : 'Invalid move sequence');
        return false;
      }
    },
    [isRunning]
  );

  const addConfig = useCallback(() => {
    if (isRunning) return;
    setConfigs((prev) => {
      if (prev.length >= MAX_LAB_CONFIGS) return prev;
      const seq = nextConfigSeqRef.current;
      nextConfigSeqRef.current += 1;
      const id = `C${seq}`;
      return [
        ...prev,
        {
          id,
          name: `Config ${id} (Alpha-Beta TT)`,
          config: createAIConfig({
            algorithm: 'alpha-beta',
            maxDepth: 4,
            moveOrdering: true,
            useTranspositionTable: true,
            personality: 'balanced',
          }),
        },
      ];
    });
  }, [isRunning]);

  const removeConfig = useCallback(
    (id: string) => {
      if (isRunning) return;
      setConfigs((prev) => {
        if (prev.length <= MIN_LAB_CONFIGS) return prev;
        return prev.filter((c) => c.id !== id);
      });
    },
    [isRunning]
  );

  const updateConfig = useCallback(
    (id: string, nextConfig: AIConfig) => {
      if (isRunning) return;
      setConfigs((prev) =>
        prev.map((c) => (c.id === id ? { ...c, config: nextConfig } : c))
      );
    },
    [isRunning]
  );

  const updateConfigName = useCallback(
    (id: string, name: string) => {
      if (isRunning) return;
      setConfigs((prev) => prev.map((c) => (c.id === id ? { ...c, name } : c)));
    },
    [isRunning]
  );

  const cancelExperiment = useCallback(() => {
    experimentEpochRef.current += 1;
    aiServiceRef.current.cancelAll();
    setIsRunning(false);
    setProgress(null);
  }, []);

  const runExperiment = useCallback(async () => {
    if (isRunning) return;
    if (boardState.isTerminal) {
      setError('Cannot benchmark a terminal (won or full) board position.');
      return;
    }

    const epoch = experimentEpochRef.current + 1;
    experimentEpochRef.current = epoch;

    const snapshotConfigs = configs.map((c) => ({
      ...c,
      config: { ...c.config, weights: { ...c.config.weights } },
    }));
    const snapshotBoard = cloneBoard(boardState.board);
    const snapshotSideToMove = boardState.sideToMove;
    const snapshotMoves = [...moves];
    const snapshotPosId = positionId;
    const snapshotPosName = positionName;
    const snapshotReps = repetitions;

    const k = snapshotConfigs.length;
    const totalSteps = k * LAB_WARMUP_RUNS + k * snapshotReps;
    const plan = buildRotatedExecutionPlan(snapshotConfigs, snapshotReps);

    setIsRunning(true);
    setError(null);
    setProgress({
      phase: 'warmup',
      currentStep: 0,
      totalSteps,
      currentConfigId: snapshotConfigs[0].id,
    });

    try {
      let stepCounter = 0;

      // 1. Warm-up phase (1 run per configuration, excluded from measurements)
      for (let i = 0; i < k; i++) {
        if (epoch !== experimentEpochRef.current) return;
        const entry = snapshotConfigs[i];
        stepCounter += 1;
        setProgress({
          phase: 'warmup',
          currentStep: stepCounter,
          totalSteps,
          currentConfigId: entry.id,
        });

        await aiServiceRef.current.requestMove(
          cloneBoard(snapshotBoard),
          snapshotSideToMove,
          entry.config
        );
      }

      // 2. Measured phase in rotated execution order
      const runsByConfig: IndividualRunMetrics[][] = Array.from({ length: k }, () => []);

      for (let r = 0; r < snapshotReps; r++) {
        const repNumber = r + 1;
        const orderIndices = plan.repetitionIndices[r];

        for (const idx of orderIndices) {
          if (epoch !== experimentEpochRef.current) return;
          const entry = snapshotConfigs[idx];
          stepCounter += 1;
          setProgress({
            phase: 'measured',
            currentStep: stepCounter,
            totalSteps,
            currentConfigId: entry.id,
            currentRepetition: repNumber,
          });

          const result = await aiServiceRef.current.requestMove(
            cloneBoard(snapshotBoard),
            snapshotSideToMove,
            entry.config
          );

          if (epoch !== experimentEpochRef.current) return;
          runsByConfig[idx].push(normalizeRunMetrics(entry.config, result, repNumber));
        }
      }

      if (epoch !== experimentEpochRef.current) return;

      const rows: LaboratoryExperimentRow[] = snapshotConfigs.map((entry, idx) =>
        aggregateConfigRuns(entry, runsByConfig[idx])
      );

      const nextReport: LaboratoryExperimentReport = {
        exportedAt: new Date().toISOString(),
        environment: getEnvironmentMetadata(),
        position: {
          id: snapshotPosId,
          name: snapshotPosName,
          moves: snapshotMoves,
          sideToMove: snapshotSideToMove,
        },
        protocol: {
          warmupRuns: LAB_WARMUP_RUNS,
          repetitions: snapshotReps,
          executionOrder: 'rotated',
          warmupOrder: plan.warmupOrder,
          repetitionOrders: plan.repetitionOrders,
        },
        results: rows,
      };

      setReport(nextReport);
      setIsRunning(false);
      setProgress(null);
    } catch (err) {
      if (epoch !== experimentEpochRef.current) return;
      setIsRunning(false);
      setProgress(null);
      if (err instanceof AICancelledError) {
        return;
      }
      setError(err instanceof Error ? err.message : 'AI Laboratory experiment failed');
    }
  }, [
    boardState.board,
    boardState.isTerminal,
    boardState.sideToMove,
    configs,
    isRunning,
    moves,
    positionId,
    positionName,
    repetitions,
  ]);

  const exportJSON = useCallback(() => {
    if (!report) return;
    downloadBlob(
      formatReportJSON(report),
      `connect4-ai-lab-${Date.now()}.json`,
      'application/json;charset=utf-8'
    );
  }, [report]);

  const exportCSV = useCallback(() => {
    if (!report) return;
    downloadBlob(
      formatLaboratoryCSV(report),
      `connect4-ai-lab-${Date.now()}.csv`,
      'text/csv;charset=utf-8'
    );
  }, [report]);

  return {
    positionId,
    positionName,
    moves,
    board: boardState.board,
    sideToMove: boardState.sideToMove,
    winner: boardState.winner,
    isTerminal: boardState.isTerminal,
    positionError,
    configs,
    repetitions,
    isRunning,
    progress,
    report,
    error,
    selectPreset,
    dropBoardColumn,
    undoLastMove,
    clearBoard,
    applyMoveSequence,
    addConfig,
    removeConfig,
    updateConfig,
    updateConfigName,
    setRepetitions,
    runExperiment,
    cancelExperiment,
    exportJSON,
    exportCSV,
  };
}
