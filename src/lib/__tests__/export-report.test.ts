import { describe, expect, it, vi } from 'vitest';
import { createAIConfig } from '../../ai/config';
import {
  downloadBlob,
  escapeCSV,
  formatBattleCSV,
  formatLaboratoryCSV,
  formatReportJSON,
  getEnvironmentMetadata,
  type AIBattleMatchReport,
  type LaboratoryExperimentReport,
} from '../export-report';

describe('export-report utilities', () => {
  describe('getEnvironmentMetadata', () => {
    it('returns valid environment details', () => {
      const env = getEnvironmentMetadata();
      expect(typeof env.userAgent).toBe('string');
      expect(typeof env.platform).toBe('string');
      expect(env.userAgent.length).toBeGreaterThan(0);
    });
  });

  describe('escapeCSV', () => {
    it('returns N/A for null and undefined', () => {
      expect(escapeCSV(null)).toBe('N/A');
      expect(escapeCSV(undefined)).toBe('N/A');
    });

    it('preserves numeric zero as "0"', () => {
      expect(escapeCSV(0)).toBe('0');
      expect(escapeCSV(0.0)).toBe('0');
    });

    it('escapes strings with commas, quotes, and newlines per RFC 4180', () => {
      expect(escapeCSV('simple')).toBe('simple');
      expect(escapeCSV('hello, world')).toBe('"hello, world"');
      expect(escapeCSV('quote "test"')).toBe('"quote ""test"""');
      expect(escapeCSV('line1\nline2')).toBe('"line1\nline2"');
    });

    it('formats booleans cleanly', () => {
      expect(escapeCSV(true)).toBe('true');
      expect(escapeCSV(false)).toBe('false');
    });
  });

  describe('formatReportJSON', () => {
    it('generates formatted indented JSON', () => {
      const data = { alpha: 1, beta: 'two', gamma: [3, 4] };
      const json = formatReportJSON(data);
      expect(json).toBe(JSON.stringify(data, null, 2));
      expect(JSON.parse(json)).toEqual(data);
    });
  });

  describe('formatLaboratoryCSV', () => {
    it('formats a complete lab report with comments, headers, and rows', () => {
      const alphaBetaConfig = createAIConfig({
        algorithm: 'alpha-beta',
        maxDepth: 4,
        moveOrdering: true,
        useTranspositionTable: true,
        personality: 'balanced',
      });

      const randomConfig = createAIConfig({
        algorithm: 'random',
        maxDepth: 1,
        moveOrdering: false,
        useTranspositionTable: false,
      });

      const report: LaboratoryExperimentReport = {
        exportedAt: '2026-11-26T10:00:00.000Z',
        environment: {
          userAgent: 'Mozilla/5.0 Vitest',
          platform: 'Win32',
          hardwareConcurrency: 8,
        },
        position: {
          id: 'B01',
          name: 'Empty opening board',
          moves: [],
          sideToMove: 1,
        },
        protocol: {
          warmupRuns: 1,
          repetitions: 3,
          executionOrder: 'rotated',
          warmupOrder: ['C1', 'C2'],
          repetitionOrders: [
            { repetition: 1, order: ['C1', 'C2'] },
            { repetition: 2, order: ['C2', 'C1'] },
            { repetition: 3, order: ['C1', 'C2'] },
          ],
        },
        results: [
          {
            configId: 'C1',
            configName: 'Alpha-Beta TT',
            config: alphaBetaConfig,
            representativeRunRepetition: 3,
            representativeRunType: 'exact-median',
            selectedColumn: 3,
            evaluationScore: 120,
            nodesExplored: 900,
            nodesPruned: 450,
            depthReached: 4,
            transpositionHits: 35,
            individualRuns: [
              {
                repetition: 1,
                executionTimeMs: 42.1,
                nodesExplored: 900,
                nodesPruned: 450,
                depthReached: 4,
                transpositionHits: 35,
                evaluationScore: 120,
                selectedColumn: 3,
                topMoves: [
                  { column: 3, score: 120, rank: 1 },
                  { column: 2, score: 80, rank: 2 },
                ],
              },
              {
                repetition: 2,
                executionTimeMs: 40.5,
                nodesExplored: 900,
                nodesPruned: 450,
                depthReached: 4,
                transpositionHits: 35,
                evaluationScore: 120,
                selectedColumn: 3,
                topMoves: [
                  { column: 3, score: 120, rank: 1 },
                  { column: 2, score: 80, rank: 2 },
                ],
              },
              {
                repetition: 3,
                executionTimeMs: 41.0,
                nodesExplored: 900,
                nodesPruned: 450,
                depthReached: 4,
                transpositionHits: 35,
                evaluationScore: 120,
                selectedColumn: 3,
                topMoves: [
                  { column: 3, score: 120, rank: 1 },
                  { column: 2, score: 80, rank: 2 },
                ],
              },
            ],
            individualRunsMs: [42.1, 40.5, 41.0],
            medianTimeMs: 41.0,
            minTimeMs: 40.5,
            maxTimeMs: 42.1,
            topMoves: [
              { column: 3, score: 120, rank: 1 },
              { column: 2, score: 80, rank: 2 },
            ],
          },
          {
            configId: 'C2',
            configName: 'Random Baseline',
            config: randomConfig,
            representativeRunRepetition: 1,
            representativeRunType: 'exact-median',
            selectedColumn: 0,
            evaluationScore: 0,
            nodesExplored: 1,
            nodesPruned: null, // N/A for random
            depthReached: null, // N/A for random
            transpositionHits: null, // N/A for random
            individualRuns: [
              {
                repetition: 1,
                executionTimeMs: 0.1,
                nodesExplored: 1,
                nodesPruned: null,
                depthReached: null,
                transpositionHits: null,
                evaluationScore: 0,
                selectedColumn: 0,
                topMoves: [],
              },
              {
                repetition: 2,
                executionTimeMs: 0.2,
                nodesExplored: 1,
                nodesPruned: null,
                depthReached: null,
                transpositionHits: null,
                evaluationScore: 0,
                selectedColumn: 0,
                topMoves: [],
              },
              {
                repetition: 3,
                executionTimeMs: 0.1,
                nodesExplored: 1,
                nodesPruned: null,
                depthReached: null,
                transpositionHits: null,
                evaluationScore: 0,
                selectedColumn: 0,
                topMoves: [],
              },
            ],
            individualRunsMs: [0.1, 0.2, 0.1],
            medianTimeMs: 0.1,
            minTimeMs: 0.1,
            maxTimeMs: 0.2,
            topMoves: [],
          },
        ],
      };

      const csv = formatLaboratoryCSV(report);
      const lines = csv.split('\n');

      // Check comments
      expect(lines[0]).toContain('# Connect Four AI Laboratory Experiment Report');
      expect(lines[1]).toContain('2026-11-26T10:00:00.000Z');
      expect(lines[3]).toContain('Empty opening board');
      expect(lines[5]).toContain('# WarmupOrder: [C1>C2]');
      expect(lines[5]).toContain('Rep1:[C1>C2]');

      // Check table header
      expect(lines[6]).toBe(
        'ConfigId,ConfigName,Algorithm,Personality,MaxDepth,TimeLimitMs,MoveOrdering,TranspositionTable,RepresentativeRun,RepresentativeRunType,SelectedColumn,Score,NodesExplored,NodesPruned,DepthReached,TTHits,MedianTimeMs,MinTimeMs,MaxTimeMs,IndividualRunsMs,TopCandidates'
      );

      // Check Alpha-Beta row
      const abRow = lines[7];
      expect(abRow).toContain(
        'C1,Alpha-Beta TT,alpha-beta,balanced,4,N/A,true,true,3,exact-median,3,120,900,450,4,35,41,40.5,42.1'
      );
      expect(abRow).toContain('col=3:score=120;col=2:score=80');

      // Check Random row handles N/A vs 0 correctly
      const randomRow = lines[8];
      expect(randomRow).toContain(
        'C2,Random Baseline,random,balanced,1,N/A,false,false,1,exact-median,0,0,1,N/A,N/A,N/A,0.1,0.1,0.2'
      );
      expect(randomRow).toContain('N/A'); // No candidates
    });
  });

  describe('formatBattleCSV', () => {
    it('formats a battle report into valid CSV lines', () => {
      const p1Config = createAIConfig({ algorithm: 'alpha-beta', maxDepth: 4 });
      const p2Config = createAIConfig({ algorithm: 'greedy', maxDepth: 1 });

      const report: AIBattleMatchReport = {
        exportedAt: '2026-11-26T10:00:00.000Z',
        environment: {
          userAgent: 'Vitest Test Runner',
          platform: 'Win32',
        },
        match: {
          player1Config: p1Config,
          player2Config: p2Config,
          winner: 1,
          moveCount: 2,
          moveHistory: [
            {
              moveNumber: 1,
              player: 1,
              col: 3,
              timeMs: 42,
              nodesExplored: 900,
              depthReached: 4,
            },
            {
              moveNumber: 2,
              player: 2,
              col: 3,
              timeMs: 5,
              nodesExplored: 7,
              depthReached: 1,
            },
          ],
        },
      };

      const csv = formatBattleCSV(report);
      const lines = csv.split('\n');

      expect(lines[0]).toContain('# Connect Four AI Battle Match Report');
      expect(lines[1]).toContain('2026-11-26T10:00:00.000Z');
      expect(lines[2]).toContain('Player 1 (Red): alpha-beta (depth=4)');
      expect(lines[3]).toContain('Player 2 (Yellow): greedy (depth=1)');
      expect(lines[4]).toContain('Outcome: Player 1 Won');
      expect(lines[5]).toContain('Total Moves: 2');
      expect(lines[6]).toBe('MoveNumber,Player,Column,TimeMs,NodesExplored,DepthReached');
      expect(lines[7]).toBe('1,1,3,42,900,4');
      expect(lines[8]).toBe('2,2,3,5,7,1');
    });
  });

  describe('downloadBlob', () => {
    it('creates object URL and triggers anchor click without error', () => {
      const createObjectURLMock = vi.fn(() => 'blob:http://localhost/mock-uuid');
      const revokeObjectURLMock = vi.fn();
      globalThis.URL.createObjectURL = createObjectURLMock;
      globalThis.URL.revokeObjectURL = revokeObjectURLMock;

      const clickMock = vi.fn();
      const origCreateElement = document.createElement.bind(document);
      vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
        const el = origCreateElement(tagName);
        if (tagName === 'a') {
          el.click = clickMock;
        }
        return el;
      });

      downloadBlob('test,data\n1,2', 'test.csv', 'text/csv');

      expect(createObjectURLMock).toHaveBeenCalled();
      expect(clickMock).toHaveBeenCalled();

      vi.restoreAllMocks();
    });
  });
});
