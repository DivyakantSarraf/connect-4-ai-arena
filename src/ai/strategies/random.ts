import { dropPiece, getValidColumns } from '../../engine/board';
import { checkWinner } from '../../engine/rules';
import {
  AITerminalBoardError,
  type AIConfig,
  type AIResult,
} from '../../types/ai';
import type { Board, Player } from '../../types/game';
import { buildTopMoves } from '../candidate-moves';
import { validateAIConfig } from '../config';
import { evaluateBoard } from '../evaluation';

/** Deterministic 32-bit PRNG (Mulberry32) for reproducible seeded Random AI. */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Random AI: selects uniformly from all legal columns.
 * Supports optional `config.seed` for reproducible move selection.
 */
export function selectRandomMove(
  board: Board,
  player: Player,
  config: AIConfig
): AIResult {
  validateAIConfig(config);
  const startTime = performance.now();

  if (checkWinner(board) !== null) {
    throw new AITerminalBoardError('Cannot select a move: game already has a winner');
  }

  const validCols = getValidColumns(board);
  if (validCols.length === 0) {
    throw new AITerminalBoardError('Cannot select a move: board is full');
  }

  const rng = config.seed !== undefined ? createSeededRng(config.seed) : Math.random;
  const chosenIndex = Math.floor(rng() * validCols.length);
  const selectedCol = validCols[chosenIndex];

  const moveScores: Record<number, number> = {};
  for (const col of validCols) {
    const drop = dropPiece(board, col, player);
    if (drop) {
      moveScores[col] = evaluateBoard(drop.board, player, config.weights, 1);
    }
  }

  const selectedScore = moveScores[selectedCol];
  const executionTimeMs = performance.now() - startTime;

  return {
    column: selectedCol,
    score: selectedScore,
    stats: {
      nodesExplored: 1,
      nodesPruned: 0,
      depthReached: 0,
      executionTimeMs,
      evaluationScore: selectedScore,
      moveScores,
      topMoves: buildTopMoves(moveScores),
    },
    explanation: `Randomly selected legal column ${selectedCol + 1} from ${validCols.length} available columns.`,
  };
}
