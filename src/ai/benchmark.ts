import { createBoard, dropPiece } from '../engine/board';
import type { Board, Player } from '../types/game';
import { createAIConfig } from './config';
import { selectAlphaBetaMove } from './strategies/minimax';

export interface BenchmarkPosition {
  id: string;
  name: string;
  category: 'opening' | 'early-game' | 'mid-game' | 'tactical' | 'near-endgame';
  moves: number[];
}

export const BENCHMARK_POSITIONS: readonly BenchmarkPosition[] = [
  { id: 'B01', name: 'Empty opening board', category: 'opening', moves: [] },
  { id: 'B02', name: 'Early center exchange', category: 'early-game', moves: [3, 3, 2, 4] },
  { id: 'B03', name: 'Mid-game A', category: 'mid-game', moves: [3, 4, 3, 2, 5, 1, 4, 3] },
  { id: 'B04', name: 'Mid-game B', category: 'mid-game', moves: [2, 3, 2, 3, 4, 5, 1, 0, 3, 4] },
  { id: 'B05', name: 'Tactical threat', category: 'tactical', moves: [3, 0, 2, 0, 4, 6] },
  {
    id: 'B06',
    name: 'Near-endgame dense board',
    category: 'near-endgame',
    moves: [
      0, 1, 0, 1, 0, 1,
      2, 3, 2, 3, 2, 3,
      4, 5, 4, 5, 4, 5,
      6, 6, 6, 0, 1, 0,
      1, 0, 1, 2, 3, 2,
    ],
  },
];

export function reconstructBoardFromMoves(moves: readonly number[]): {
  board: Board;
  nextPlayer: Player;
} {
  let board = createBoard();
  let player: Player = 1;
  for (const col of moves) {
    const drop = dropPiece(board, col, player);
    if (!drop) {
      throw new Error(`Illegal benchmark move at column ${col}`);
    }
    board = drop.board;
    player = player === 1 ? 2 : 1;
  }
  return { board, nextPlayer: player };
}

export interface TTBenchmarkRow {
  positionId: string;
  name: string;
  depth: number;
  scoresMatch: boolean;
  baselineNodes: number;
  ttNodes: number;
  nodeReductionPct: number;
  baselinePruned: number;
  ttPruned: number;
  ttHits: number;
  baselineMedianMs: number;
  ttMedianMs: number;
  speedupRatio: number;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

/**
 * Benchmarks Alpha-Beta without TT vs Alpha-Beta with TT on identical positions,
 * depths, weights, and move-ordering settings across repeated runs.
 */
export function runTranspositionBenchmark(options: {
  depth?: number;
  repetitions?: number;
  warmupRuns?: number;
} = {}): TTBenchmarkRow[] {
  const depth = options.depth ?? 5;
  const repetitions = options.repetitions ?? 5;
  const warmupRuns = options.warmupRuns ?? 1;

  const rows: TTBenchmarkRow[] = [];

  for (const pos of BENCHMARK_POSITIONS) {
    const { board, nextPlayer } = reconstructBoardFromMoves(pos.moves);
    const baselineConfig = createAIConfig({
      algorithm: 'alpha-beta',
      maxDepth: depth,
      moveOrdering: true,
      useTranspositionTable: false,
    });
    const ttConfig = createAIConfig({
      algorithm: 'alpha-beta',
      maxDepth: depth,
      moveOrdering: true,
      useTranspositionTable: true,
    });

    for (let w = 0; w < warmupRuns; w++) {
      selectAlphaBetaMove(board, nextPlayer, baselineConfig);
      selectAlphaBetaMove(board, nextPlayer, ttConfig);
    }

    const baseTimes: number[] = [];
    const ttTimes: number[] = [];
    let lastBase = selectAlphaBetaMove(board, nextPlayer, baselineConfig);
    let lastTT = selectAlphaBetaMove(board, nextPlayer, ttConfig);

    for (let r = 0; r < repetitions; r++) {
      lastBase = selectAlphaBetaMove(board, nextPlayer, baselineConfig);
      baseTimes.push(lastBase.stats.executionTimeMs);

      lastTT = selectAlphaBetaMove(board, nextPlayer, ttConfig);
      ttTimes.push(lastTT.stats.executionTimeMs);
    }

    const baselineMedianMs = median(baseTimes);
    const ttMedianMs = median(ttTimes);
    const nodeReductionPct =
      lastBase.stats.nodesExplored > 0
        ? ((lastBase.stats.nodesExplored - lastTT.stats.nodesExplored) /
            lastBase.stats.nodesExplored) *
          100
        : 0;
    const speedupRatio = ttMedianMs > 0 ? baselineMedianMs / ttMedianMs : 1;

    rows.push({
      positionId: pos.id,
      name: pos.name,
      depth,
      scoresMatch: lastBase.score === lastTT.score,
      baselineNodes: lastBase.stats.nodesExplored,
      ttNodes: lastTT.stats.nodesExplored,
      nodeReductionPct,
      baselinePruned: lastBase.stats.nodesPruned,
      ttPruned: lastTT.stats.nodesPruned,
      ttHits: lastTT.stats.transpositionHits ?? 0,
      baselineMedianMs,
      ttMedianMs,
      speedupRatio,
    });
  }

  return rows;
}
