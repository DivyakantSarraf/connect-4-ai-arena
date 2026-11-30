import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { AIService } from '../../../ai/ai-service';
import { createAIConfig } from '../../../ai/config';
import * as exportReport from '../../../lib/export-report';
import { AICancelledError, type AIConfig, type AIResult } from '../../../types/ai';
import type { Board, Player } from '../../../types/game';
import {
  aggregateConfigRuns,
  buildRotatedExecutionPlan,
  MAX_LAB_CONFIGS,
  MIN_LAB_CONFIGS,
  normalizeRunMetrics,
  parseMoveSequenceInput,
  useAILaboratory,
  type LabExperimentConfig,
} from '../hooks/useAILaboratory';

function makeResult(overrides: {
  column?: number;
  score?: number;
  executionTimeMs?: number;
  nodesExplored?: number;
  nodesPruned?: number;
  depthReached?: number;
  transpositionHits?: number;
  topMoves?: Array<{ column: number; score: number; rank: number }>;
}): AIResult {
  const column = overrides.column ?? 3;
  const score = overrides.score ?? 15;
  return {
    column,
    score,
    stats: {
      nodesExplored: overrides.nodesExplored ?? 100,
      nodesPruned: overrides.nodesPruned ?? 0,
      depthReached: overrides.depthReached ?? 4,
      executionTimeMs: overrides.executionTimeMs ?? 10,
      evaluationScore: score,
      moveScores: { [column]: score },
      topMoves: overrides.topMoves ?? [{ column, score, rank: 1 }],
      transpositionHits: overrides.transpositionHits,
    },
    explanation: `Selected column ${column + 1}.`,
  };
}

describe('useAILaboratory & benchmark runner', () => {
  describe('pure helpers', () => {
    it('normalizeRunMetrics distinguishes N/A (null) from genuine 0 across algorithms', () => {
      const randomCfg = createAIConfig({ algorithm: 'random', maxDepth: 1 });
      const minimaxCfg = createAIConfig({ algorithm: 'minimax', maxDepth: 4 });
      const abNoTTCfg = createAIConfig({
        algorithm: 'alpha-beta',
        maxDepth: 4,
        useTranspositionTable: false,
      });
      const abWithTTCfg = createAIConfig({
        algorithm: 'alpha-beta',
        maxDepth: 4,
        useTranspositionTable: true,
      });
      const idTimedOutCfg = createAIConfig({
        algorithm: 'iterative-deepening',
        maxDepth: 6,
        timeLimitMs: 100,
        useTranspositionTable: true,
      });

      const zeroRaw = makeResult({
        nodesPruned: 0,
        depthReached: 0,
        transpositionHits: 0,
      });

      expect(normalizeRunMetrics(randomCfg, zeroRaw, 1)).toMatchObject({
        nodesPruned: null,
        depthReached: null,
        transpositionHits: null,
      });

      expect(normalizeRunMetrics(minimaxCfg, zeroRaw, 1)).toMatchObject({
        nodesPruned: null,
        depthReached: 0,
        transpositionHits: null,
      });

      expect(normalizeRunMetrics(abNoTTCfg, zeroRaw, 1)).toMatchObject({
        nodesPruned: 0,
        depthReached: 0,
        transpositionHits: null,
      });

      expect(normalizeRunMetrics(abWithTTCfg, zeroRaw, 1)).toMatchObject({
        nodesPruned: 0,
        depthReached: 0,
        transpositionHits: 0,
      });

      expect(normalizeRunMetrics(idTimedOutCfg, zeroRaw, 1)).toMatchObject({
        nodesPruned: 0,
        depthReached: 0, // genuine 0 when ID times out before depth 1
        transpositionHits: 0,
      });
    });

    it('aggregateConfigRuns calculates mathematical median and upper-middle representative run for 10 repetitions', () => {
      const entry: LabExperimentConfig = {
        id: 'C1',
        name: 'Alpha-Beta (d=4)',
        config: createAIConfig({ algorithm: 'alpha-beta', maxDepth: 4 }),
      };

      // 10 runs with unsorted executionTimeMs:
      // Sorted times: [10, 12, 14, 16, 18, 22, 24, 26, 28, 30]
      // Mathematical median = (18 + 22) / 2 = 20
      // Upper-middle run = sorted[5] -> executionTimeMs: 22 (repetition 7)
      const times = [28, 10, 24, 16, 30, 12, 22, 14, 26, 18];
      const runs = times.map((ms, idx) =>
        normalizeRunMetrics(
          entry.config,
          makeResult({
            executionTimeMs: ms,
            column: idx % 7,
            score: ms * 10,
            nodesExplored: ms * 100,
            nodesPruned: ms * 5,
            topMoves: [{ column: idx % 7, score: ms * 10, rank: 1 }],
          }),
          idx + 1
        )
      );

      const row = aggregateConfigRuns(entry, runs);

      expect(row.medianTimeMs).toBe(20);
      expect(row.minTimeMs).toBe(10);
      expect(row.maxTimeMs).toBe(30);
      expect(row.representativeRunType).toBe('upper-middle');
      expect(row.representativeRunRepetition).toBe(7); // times[6] === 22
      expect(row.selectedColumn).toBe(6);
      expect(row.evaluationScore).toBe(220);
      expect(row.topMoves).toEqual([{ column: 6, score: 220, rank: 1 }]);
      expect(row.individualRuns).toHaveLength(10);
      expect(row.individualRunsMs).toEqual(times);
    });

    it('buildRotatedExecutionPlan records stable config IDs for warmup and every measured repetition', () => {
      const configs: LabExperimentConfig[] = [
        { id: 'C1', name: 'A', config: createAIConfig({ algorithm: 'greedy' }) },
        { id: 'C2', name: 'B', config: createAIConfig({ algorithm: 'minimax', maxDepth: 3 }) },
        { id: 'C3', name: 'C', config: createAIConfig({ algorithm: 'alpha-beta', maxDepth: 4 }) },
      ];

      const plan = buildRotatedExecutionPlan(configs, 3);
      expect(plan.warmupOrder).toEqual(['C1', 'C2', 'C3']);
      expect(plan.repetitionOrders).toEqual([
        { repetition: 1, order: ['C1', 'C2', 'C3'] },
        { repetition: 2, order: ['C2', 'C3', 'C1'] },
        { repetition: 3, order: ['C3', 'C1', 'C2'] },
      ]);
    });

    it('parseMoveSequenceInput converts 1-based columns to 0-based moves and rejects illegal sequences', () => {
      const parsed = parseMoveSequenceInput('4, 4, 3');
      expect(parsed.moves).toEqual([3, 3, 2]);
      expect(parsed.nextPlayer).toBe(2);

      expect(() => parseMoveSequenceInput('8')).toThrow(/out of range/i);
      expect(() => parseMoveSequenceInput('abc')).toThrow(/invalid column/i);
    });
  });

  describe('hook lifecycle & sequential runner', () => {
    it('executes 1 discarded warmup per config, rotates repetitions sequentially, clones boards, and preserves full run telemetry', async () => {
      const recordedCalls: Array<{
        algorithm: string;
        boardRef: Board;
        player: Player;
      }> = [];

      let callSeq = 0;
      const mockService = {
        requestMove: vi.fn(async (board: Board, player: Player, config: AIConfig) => {
          callSeq += 1;
          recordedCalls.push({ algorithm: config.algorithm, boardRef: board, player });
          return makeResult({
            column: callSeq % 7,
            score: callSeq * 5,
            executionTimeMs: callSeq * 10,
            nodesExplored: callSeq * 50,
            nodesPruned: config.algorithm === 'alpha-beta' ? callSeq * 12 : 0,
            depthReached: config.maxDepth,
            topMoves: [
              { column: callSeq % 7, score: callSeq * 5, rank: 1 },
              { column: (callSeq + 1) % 7, score: callSeq * 2, rank: 2 },
            ],
          });
        }),
        cancelAll: vi.fn(),
        terminate: vi.fn(),
      } as unknown as AIService;

      const { result } = renderHook(() => useAILaboratory({ aiService: mockService }));

      // Default is 3 configs (C1=greedy, C2=minimax, C3=alpha-beta), 3 repetitions
      expect(result.current.configs.map((c) => c.id)).toEqual(['C1', 'C2', 'C3']);
      expect(result.current.repetitions).toBe(3);

      await act(async () => {
        await result.current.runExperiment();
      });

      // 3 warmup + 3*3 measured = 12 sequential calls
      expect(recordedCalls).toHaveLength(12);

      // Warmup order: C1, C2, C3
      expect(recordedCalls.slice(0, 3).map((c) => c.algorithm)).toEqual([
        'greedy',
        'minimax',
        'alpha-beta',
      ]);

      // Measured Rep 1: C1, C2, C3
      expect(recordedCalls.slice(3, 6).map((c) => c.algorithm)).toEqual([
        'greedy',
        'minimax',
        'alpha-beta',
      ]);
      // Measured Rep 2: C2, C3, C1
      expect(recordedCalls.slice(6, 9).map((c) => c.algorithm)).toEqual([
        'minimax',
        'alpha-beta',
        'greedy',
      ]);
      // Measured Rep 3: C3, C1, C2
      expect(recordedCalls.slice(9, 12).map((c) => c.algorithm)).toEqual([
        'alpha-beta',
        'greedy',
        'minimax',
      ]);

      // Every call receives a distinct cloned Board instance and identical sideToMove
      const boardRefs = new Set(recordedCalls.map((c) => c.boardRef));
      expect(boardRefs.size).toBe(12);
      expect(recordedCalls.every((c) => c.player === result.current.sideToMove)).toBe(true);

      const report = result.current.report!;
      expect(report).not.toBeNull();
      expect(report.protocol).toEqual({
        warmupRuns: 1,
        repetitions: 3,
        executionOrder: 'rotated',
        warmupOrder: ['C1', 'C2', 'C3'],
        repetitionOrders: [
          { repetition: 1, order: ['C1', 'C2', 'C3'] },
          { repetition: 2, order: ['C2', 'C3', 'C1'] },
          { repetition: 3, order: ['C3', 'C1', 'C2'] },
        ],
      });

      // Warmup calls (10ms, 20ms, 30ms) were excluded; C1 measured calls are #4 (40ms), #9 (90ms), #11 (110ms)
      const c1Row = report.results[0];
      expect(c1Row.configId).toBe('C1');
      expect(c1Row.individualRunsMs).toEqual([40, 90, 110]);
      expect(c1Row.medianTimeMs).toBe(90);
      expect(c1Row.representativeRunType).toBe('exact-median');
      expect(c1Row.representativeRunRepetition).toBe(2);
      expect(c1Row.nodesPruned).toBeNull(); // greedy -> N/A
      expect(c1Row.individualRuns[1].topMoves).toHaveLength(2);
    });

    it('enforces 2–4 configuration bounds and blocks running on terminal board positions', async () => {
      const mockService = {
        requestMove: vi.fn(),
        cancelAll: vi.fn(),
        terminate: vi.fn(),
      } as unknown as AIService;

      const { result } = renderHook(() => useAILaboratory({ aiService: mockService }));

      // Add up to MAX_LAB_CONFIGS (4)
      act(() => {
        result.current.addConfig();
        result.current.addConfig();
      });
      expect(result.current.configs).toHaveLength(MAX_LAB_CONFIGS);

      // Remove down to MIN_LAB_CONFIGS (2)
      act(() => {
        result.current.removeConfig('C1');
        result.current.removeConfig('C2');
        result.current.removeConfig('C3');
      });
      expect(result.current.configs).toHaveLength(MIN_LAB_CONFIGS);

      // Set a winning board position (P1 vertical in col 1 -> 0-based col 0)
      act(() => {
        result.current.applyMoveSequence('1 2 1 2 1 2 1');
      });
      expect(result.current.isTerminal).toBe(true);

      await act(async () => {
        await result.current.runExperiment();
      });
      expect(result.current.error).toMatch(/terminal/i);
      expect(mockService.requestMove).not.toHaveBeenCalled();
    });

    it('cancels mid-experiment, discards partial results, and exports JSON/CSV', async () => {
      let rejectPending: ((err: Error) => void) | null = null;
      const cancelAll = vi.fn(() => {
        if (rejectPending) {
          rejectPending(new AICancelledError());
          rejectPending = null;
        }
      });

      const mockService = {
        requestMove: vi.fn(
          () =>
            new Promise<AIResult>((_resolve, reject) => {
              rejectPending = reject;
            })
        ),
        cancelAll,
        terminate: vi.fn(),
      } as unknown as AIService;

      const { result, unmount } = renderHook(() =>
        useAILaboratory({ aiService: mockService })
      );

      let runPromise: Promise<void>;
      act(() => {
        runPromise = result.current.runExperiment();
      });
      expect(result.current.isRunning).toBe(true);

      act(() => {
        result.current.cancelExperiment();
      });
      await act(async () => {
        await runPromise!;
      });

      expect(cancelAll).toHaveBeenCalled();
      expect(result.current.isRunning).toBe(false);
      expect(result.current.report).toBeNull();
      expect(result.current.error).toBeNull();

      // Export no-ops safely when report is null
      const downloadSpy = vi.spyOn(exportReport, 'downloadBlob').mockImplementation(() => {});
      act(() => {
        result.current.exportJSON();
        result.current.exportCSV();
      });
      expect(downloadSpy).not.toHaveBeenCalled();
      downloadSpy.mockRestore();

      unmount();
      expect(cancelAll).toHaveBeenCalledTimes(2);
    });
  });
});
