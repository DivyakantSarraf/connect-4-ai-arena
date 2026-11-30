import { dropPiece, getValidColumns } from '../../engine/board';
import { checkWinner } from '../../engine/rules';
import { TOTAL_CELLS } from '../../lib/constants';
import {
  AITerminalBoardError,
  type AIConfig,
  type AIResult,
} from '../../types/ai';
import type { Board, Player } from '../../types/game';
import {
  buildTopMoves,
  compareCandidateMoves,
  selectBestColumnFromScores,
} from '../candidate-moves';
import { validateAIConfig } from '../config';
import {
  evaluateBoard,
  evaluateHeuristic,
  evaluateTerminal,
  getOpponent,
} from '../evaluation';
import { orderMoves } from '../move-ordering';
import {
  computeZobristHash,
  denormalizeScoreFromTT,
  normalizeScoreForTT,
  TranspositionTable,
  updateZobristHash,
  type TTBound,
} from '../transposition';

interface SearchCounters {
  nodesExplored: number;
  nodesPruned: number;
  transpositionHits: number;
}

class SearchTimeoutError extends Error {
  constructor() {
    super('AI search deadline exceeded');
    this.name = 'SearchTimeoutError';
  }
}

const DEADLINE_CHECK_MASK = 127;

function prioritizeMove(cols: number[], bestMove: number | undefined): number[] {
  if (bestMove === undefined) return cols;
  const idx = cols.indexOf(bestMove);
  if (idx <= 0) return cols;
  return [bestMove, ...cols.slice(0, idx), ...cols.slice(idx + 1)];
}

function searchNode(
  board: Board,
  remainingDepth: number,
  ply: number,
  alpha: number,
  beta: number,
  maximizingPlayer: boolean,
  rootPlayer: Player,
  config: AIConfig,
  useAlphaBeta: boolean,
  counters: SearchCounters,
  deadlineMs?: number,
  tt?: TranspositionTable,
  hash?: bigint,
  winThreshold = 0
): number {
  counters.nodesExplored++;

  if (
    deadlineMs !== undefined &&
    (counters.nodesExplored & DEADLINE_CHECK_MASK) === 0 &&
    performance.now() >= deadlineMs
  ) {
    throw new SearchTimeoutError();
  }

  const terminal = evaluateTerminal(board, rootPlayer, config.weights.win, ply);
  if (terminal !== null) {
    return terminal;
  }

  if (remainingDepth <= 0) {
    return evaluateHeuristic(board, rootPlayer, config.weights);
  }

  let localAlpha = alpha;
  let localBeta = beta;
  const origAlpha = alpha;
  const origBeta = beta;

  let ttBestMove: number | undefined;
  if (useAlphaBeta && tt !== undefined && hash !== undefined) {
    const entry = tt.get(hash);
    if (entry !== undefined) {
      ttBestMove = entry.bestMove;
      if (entry.depth >= remainingDepth) {
        const ttScore = denormalizeScoreFromTT(entry.score, ply, winThreshold);
        if (entry.flag === 'EXACT') {
          counters.transpositionHits++;
          return ttScore;
        }
        if (entry.flag === 'LOWERBOUND' && ttScore > localAlpha) {
          localAlpha = ttScore;
        } else if (entry.flag === 'UPPERBOUND' && ttScore < localBeta) {
          localBeta = ttScore;
        }
        if (localAlpha >= localBeta) {
          counters.transpositionHits++;
          counters.nodesPruned++;
          return ttScore;
        }
      }
    }
  }

  const turnPlayer = maximizingPlayer ? rootPlayer : getOpponent(rootPlayer);
  const orderedCols = orderMoves(board, turnPlayer, config.moveOrdering);
  const cols = prioritizeMove(orderedCols, ttBestMove);
  if (cols.length === 0) {
    return 0;
  }

  let bestMove = cols[0];

  if (maximizingPlayer) {
    let best = -Infinity;
    for (let i = 0; i < cols.length; i++) {
      const col = cols[i];
      const drop = dropPiece(board, col, turnPlayer);
      if (!drop) continue;

      const nextHash =
        hash !== undefined
          ? updateZobristHash(hash, drop.row, col, turnPlayer)
          : undefined;

      const score = searchNode(
        drop.board,
        remainingDepth - 1,
        ply + 1,
        localAlpha,
        localBeta,
        false,
        rootPlayer,
        config,
        useAlphaBeta,
        counters,
        deadlineMs,
        tt,
        nextHash,
        winThreshold
      );

      if (score > best) {
        best = score;
        bestMove = col;
      }

      if (useAlphaBeta) {
        if (best > localAlpha) {
          localAlpha = best;
        }
        if (localAlpha >= localBeta) {
          counters.nodesPruned += cols.length - 1 - i;
          break;
        }
      }
    }

    if (useAlphaBeta && tt !== undefined && hash !== undefined) {
      const flag: TTBound =
        best <= origAlpha ? 'UPPERBOUND' : best >= origBeta ? 'LOWERBOUND' : 'EXACT';
      tt.set({
        key: hash,
        depth: remainingDepth,
        flag,
        score: normalizeScoreForTT(best, ply, winThreshold),
        bestMove,
      });
    }

    return best;
  }

  let best = Infinity;
  for (let i = 0; i < cols.length; i++) {
    const col = cols[i];
    const drop = dropPiece(board, col, turnPlayer);
    if (!drop) continue;

    const nextHash =
      hash !== undefined
        ? updateZobristHash(hash, drop.row, col, turnPlayer)
        : undefined;

    const score = searchNode(
      drop.board,
      remainingDepth - 1,
      ply + 1,
      localAlpha,
      localBeta,
      true,
      rootPlayer,
      config,
      useAlphaBeta,
      counters,
      deadlineMs,
      tt,
      nextHash,
      winThreshold
    );

    if (score < best) {
      best = score;
      bestMove = col;
    }

    if (useAlphaBeta) {
      if (best < localBeta) {
        localBeta = best;
      }
      if (localAlpha >= localBeta) {
        counters.nodesPruned += cols.length - 1 - i;
        break;
      }
    }
  }

  if (useAlphaBeta && tt !== undefined && hash !== undefined) {
    const flag: TTBound =
      best <= origAlpha ? 'UPPERBOUND' : best >= origBeta ? 'LOWERBOUND' : 'EXACT';
    tt.set({
      key: hash,
      depth: remainingDepth,
      flag,
      score: normalizeScoreForTT(best, ply, winThreshold),
      bestMove,
    });
  }

  return best;
}

function assertPlayableBoard(board: Board): number[] {
  if (checkWinner(board) !== null) {
    throw new AITerminalBoardError('Cannot select a move: game already has a winner');
  }

  const validCols = getValidColumns(board);
  if (validCols.length === 0) {
    throw new AITerminalBoardError('Cannot select a move: board is full');
  }

  return validCols;
}

function runFixedDepthIteration(
  board: Board,
  player: Player,
  depth: number,
  rootCols: number[],
  config: AIConfig,
  useAlphaBeta: boolean,
  counters: SearchCounters,
  deadlineMs?: number,
  tt?: TranspositionTable,
  rootHash?: bigint,
  winThreshold = 0
): { moveScores: Record<number, number>; selectedCol: number; bestScore: number } {
  counters.nodesExplored++; // Root node

  const moveScores: Record<number, number> = {};
  let alpha = -Infinity;

  for (const col of rootCols) {
    if (deadlineMs !== undefined && performance.now() >= deadlineMs) {
      throw new SearchTimeoutError();
    }

    const drop = dropPiece(board, col, player);
    if (!drop) continue;

    const childHash =
      rootHash !== undefined
        ? updateZobristHash(rootHash, drop.row, col, player)
        : undefined;

    const score = searchNode(
      drop.board,
      depth - 1,
      1,
      useAlphaBeta ? alpha : -Infinity,
      Infinity,
      false,
      player,
      config,
      useAlphaBeta,
      counters,
      deadlineMs,
      tt,
      childHash,
      winThreshold
    );

    moveScores[col] = score;
    if (useAlphaBeta && score > alpha) {
      alpha = score;
    }
  }

  const selectedCol = selectBestColumnFromScores(moveScores);
  return {
    moveScores,
    selectedCol,
    bestScore: moveScores[selectedCol],
  };
}

function runFixedDepthSearch(
  board: Board,
  player: Player,
  config: AIConfig,
  useAlphaBeta: boolean
): AIResult {
  validateAIConfig(config);
  const startTime = performance.now();
  assertPlayableBoard(board);

  const rootCols = orderMoves(board, player, config.moveOrdering);
  const counters: SearchCounters = {
    nodesExplored: 0,
    nodesPruned: 0,
    transpositionHits: 0,
  };

  const useTT = useAlphaBeta && config.useTranspositionTable === true;
  const tt = useTT ? new TranspositionTable() : undefined;
  const rootHash = useTT ? computeZobristHash(board, player) : undefined;
  const winThreshold = config.weights.win - TOTAL_CELLS * 2;

  const { moveScores, selectedCol, bestScore } = runFixedDepthIteration(
    board,
    player,
    config.maxDepth,
    rootCols,
    config,
    useAlphaBeta,
    counters,
    undefined,
    tt,
    rootHash,
    winThreshold
  );

  const executionTimeMs = performance.now() - startTime;
  const label = useAlphaBeta ? 'Minimax + Alpha-Beta' : 'Minimax';

  return {
    column: selectedCol,
    score: bestScore,
    stats: {
      nodesExplored: counters.nodesExplored,
      nodesPruned: counters.nodesPruned,
      depthReached: config.maxDepth,
      executionTimeMs,
      evaluationScore: bestScore,
      moveScores,
      topMoves: buildTopMoves(moveScores),
      ...(useTT ? { transpositionHits: counters.transpositionHits } : {}),
    },
    explanation: `${label} (depth ${config.maxDepth}) selected column ${selectedCol + 1} with score ${bestScore}.`,
  };
}

/**
 * Standard Minimax search up to `config.maxDepth` with deterministic center-first tie-breaking.
 */
export function selectMinimaxMove(
  board: Board,
  player: Player,
  config: AIConfig
): AIResult {
  return runFixedDepthSearch(board, player, config, false);
}

/**
 * Minimax with Alpha-Beta Pruning up to `config.maxDepth`,
 * preserving the exact optimal evaluation score of standard Minimax.
 */
export function selectAlphaBetaMove(
  board: Board,
  player: Player,
  config: AIConfig
): AIResult {
  return runFixedDepthSearch(board, player, config, true);
}

/**
 * Iterative Deepening Alpha-Beta search from depth 1 up to `config.maxDepth`.
 */
export function selectIterativeDeepeningMove(
  board: Board,
  player: Player,
  config: AIConfig
): AIResult {
  validateAIConfig(config);
  const startTime = performance.now();
  assertPlayableBoard(board);

  const deadlineMs =
    config.timeLimitMs !== undefined ? startTime + config.timeLimitMs : undefined;
  const totalCounters: SearchCounters = {
    nodesExplored: 0,
    nodesPruned: 0,
    transpositionHits: 0,
  };

  const useTT = config.useTranspositionTable === true;
  const tt = useTT ? new TranspositionTable() : undefined;
  const rootHash = useTT ? computeZobristHash(board, player) : undefined;
  const winThreshold = config.weights.win - TOTAL_CELLS * 2;

  let rootCols = orderMoves(board, player, config.moveOrdering);
  let lastCompleted: {
    depth: number;
    moveScores: Record<number, number>;
    selectedCol: number;
    bestScore: number;
  } | null = null;
  let timedOut = false;

  for (let depth = 1; depth <= config.maxDepth; depth++) {
    if (deadlineMs !== undefined && performance.now() >= deadlineMs) {
      timedOut = true;
      break;
    }

    try {
      const iteration = runFixedDepthIteration(
        board,
        player,
        depth,
        rootCols,
        config,
        true,
        totalCounters,
        deadlineMs,
        tt,
        rootHash,
        winThreshold
      );

      lastCompleted = {
        depth,
        ...iteration,
      };

      if (config.moveOrdering) {
        rootCols = [...rootCols].sort((a, b) =>
          compareCandidateMoves(
            { column: a, score: iteration.moveScores[a] },
            { column: b, score: iteration.moveScores[b] }
          )
        );
      }
    } catch (err) {
      if (err instanceof SearchTimeoutError) {
        timedOut = true;
        break;
      }
      throw err;
    }
  }

  const executionTimeMs = performance.now() - startTime;

  if (lastCompleted === null) {
    const fallbackCol = rootCols[0];
    const drop = dropPiece(board, fallbackCol, player)!;
    const fallbackScore = evaluateBoard(drop.board, player, config.weights, 1);
    const moveScores: Record<number, number> = { [fallbackCol]: fallbackScore };

    return {
      column: fallbackCol,
      score: fallbackScore,
      stats: {
        nodesExplored: totalCounters.nodesExplored,
        nodesPruned: totalCounters.nodesPruned,
        depthReached: 0,
        executionTimeMs,
        evaluationScore: fallbackScore,
        moveScores,
        topMoves: buildTopMoves(moveScores),
        ...(useTT ? { transpositionHits: totalCounters.transpositionHits } : {}),
      },
      explanation: `Iterative Deepening timed out before completing depth 1; returned deterministic legal fallback column ${fallbackCol + 1}.`,
    };
  }

  const timeoutNote = timedOut
    ? ` (stopped early at time limit before depth ${lastCompleted.depth + 1} completed)`
    : '';

  return {
    column: lastCompleted.selectedCol,
    score: lastCompleted.bestScore,
    stats: {
      nodesExplored: totalCounters.nodesExplored,
      nodesPruned: totalCounters.nodesPruned,
      depthReached: lastCompleted.depth,
      executionTimeMs,
      evaluationScore: lastCompleted.bestScore,
      moveScores: lastCompleted.moveScores,
      topMoves: buildTopMoves(lastCompleted.moveScores),
      ...(useTT ? { transpositionHits: totalCounters.transpositionHits } : {}),
    },
    explanation: `Iterative Deepening completed depth ${lastCompleted.depth}${timeoutNote} and selected column ${lastCompleted.selectedCol + 1} with score ${lastCompleted.bestScore}.`,
  };
}
