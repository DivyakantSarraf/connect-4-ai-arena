import { describe, expect, it } from 'vitest';
import { createBoard, dropPiece } from '../../engine/board';
import type { Player } from '../../types/game';
import {
  BENCHMARK_POSITIONS,
  reconstructBoardFromMoves,
  runTranspositionBenchmark,
} from '../benchmark';
import { createAIConfig } from '../config';
import { selectAlphaBetaMove } from '../strategies/minimax';
import {
  computeZobristHash,
  denormalizeScoreFromTT,
  normalizeScoreForTT,
  TranspositionTable,
  updateZobristHash,
} from '../transposition';

describe('Zobrist Hashing', () => {
  it('produces deterministic hashes for identical board and player', () => {
    const board = dropPiece(createBoard(), 3, 1)!.board;
    expect(computeZobristHash(board, 2)).toBe(computeZobristHash(board, 2));
  });

  it('produces different hashes for identical boards with different side-to-move', () => {
    const board = dropPiece(createBoard(), 3, 1)!.board;
    expect(computeZobristHash(board, 1)).not.toBe(computeZobristHash(board, 2));
  });

  it('maintains full vs incremental hash consistency across a sequence of moves', () => {
    let board = createBoard();
    let player: Player = 1;
    let hash = computeZobristHash(board, player);

    const moves = [3, 3, 2, 4, 3, 2, 5, 1, 4, 0, 6];
    for (const col of moves) {
      const drop = dropPiece(board, col, player)!;
      board = drop.board;
      hash = updateZobristHash(hash, drop.row, col, player);
      player = player === 1 ? 2 : 1;

      expect(hash).toBe(computeZobristHash(board, player));
    }
  });
});

describe('TranspositionTable', () => {
  it('supports insertion, lookup, depth-preferred replacement, and capacity limits', () => {
    const tt = new TranspositionTable(2);

    tt.set({ key: 1n, depth: 3, flag: 'EXACT', score: 42, bestMove: 3 });
    expect(tt.get(1n)?.score).toBe(42);

    // Shallower entry does not overwrite deeper entry
    tt.set({ key: 1n, depth: 2, flag: 'EXACT', score: 99, bestMove: 0 });
    expect(tt.get(1n)?.score).toBe(42);

    // Equal or deeper entry replaces existing entry
    tt.set({ key: 1n, depth: 4, flag: 'LOWERBOUND', score: 55, bestMove: 2 });
    expect(tt.get(1n)?.score).toBe(55);
    expect(tt.get(1n)?.flag).toBe('LOWERBOUND');

    // Capacity eviction (FIFO oldest key evicted when inserting 3rd key)
    tt.set({ key: 2n, depth: 1, flag: 'UPPERBOUND', score: -10, bestMove: 4 });
    tt.set({ key: 3n, depth: 2, flag: 'EXACT', score: 10, bestMove: 1 });
    expect(tt.size).toBe(2);
    expect(tt.get(1n)).toBeUndefined();
    expect(tt.get(2n)).toBeDefined();
    expect(tt.get(3n)).toBeDefined();
  });

  it('normalizes and denormalizes mate-distance terminal scores across plies', () => {
    const winThreshold = 999_900;
    // Win in 3 plies from root, stored at ply 2
    const storedWin = normalizeScoreForTT(999_997, 2, winThreshold);
    expect(storedWin).toBe(999_999);
    // Retrieved later at ply 4 -> corresponds to win at ply 5
    expect(denormalizeScoreFromTT(storedWin, 4, winThreshold)).toBe(999_995);

    // Loss in 3 plies from root, stored at ply 2
    const storedLoss = normalizeScoreForTT(-999_997, 2, winThreshold);
    expect(storedLoss).toBe(-999_999);
    expect(denormalizeScoreFromTT(storedLoss, 4, winThreshold)).toBe(-999_995);

    // Non-terminal scores are untouched
    expect(normalizeScoreForTT(120, 3, winThreshold)).toBe(120);
    expect(denormalizeScoreFromTT(120, 5, winThreshold)).toBe(120);
  });
});

describe('Alpha-Beta with Transposition Table Integration & Benchmark', () => {
  it('omits transpositionHits when TT is disabled (default)', () => {
    const config = createAIConfig({ algorithm: 'alpha-beta', maxDepth: 4 });
    expect(config.useTranspositionTable).toBeUndefined();

    const result = selectAlphaBetaMove(createBoard(), 1, config);
    expect(result.stats.transpositionHits).toBeUndefined();
  });

  it('matches non-TT Alpha-Beta optimal scores across all benchmark positions', () => {
    for (const pos of BENCHMARK_POSITIONS) {
      const { board, nextPlayer } = reconstructBoardFromMoves(pos.moves);
      const baseConfig = createAIConfig({
        algorithm: 'alpha-beta',
        maxDepth: 4,
        moveOrdering: true,
        useTranspositionTable: false,
      });
      const ttConfig = createAIConfig({
        algorithm: 'alpha-beta',
        maxDepth: 4,
        moveOrdering: true,
        useTranspositionTable: true,
      });

      const base = selectAlphaBetaMove(board, nextPlayer, baseConfig);
      const tt = selectAlphaBetaMove(board, nextPlayer, ttConfig);

      expect(tt.score).toBe(base.score);
      expect(tt.stats.transpositionHits).toBeGreaterThanOrEqual(0);
    }
  });

  it('runs reproducible TT vs non-TT benchmark across all positions', () => {
    const rows = runTranspositionBenchmark({
      depth: 5,
      repetitions: 3,
      warmupRuns: 1,
    });

    expect(rows).toHaveLength(BENCHMARK_POSITIONS.length);
    for (const row of rows) {
      expect(row.scoresMatch).toBe(true);
      expect(row.baselineNodes).toBeGreaterThan(0);
      expect(row.ttNodes).toBeGreaterThan(0);
    }

    // Log measured benchmark results for inspection
    console.info('\n[TT Benchmark depth=5]');
    for (const r of rows) {
      console.info(
        `${r.positionId} (${r.name}): baseNodes=${r.baselineNodes}, ttNodes=${r.ttNodes} (${r.nodeReductionPct.toFixed(1)}% red), hits=${r.ttHits}, baseMed=${r.baselineMedianMs.toFixed(2)}ms, ttMed=${r.ttMedianMs.toFixed(2)}ms, speedup=${r.speedupRatio.toFixed(2)}x`
      );
    }
  });
});
