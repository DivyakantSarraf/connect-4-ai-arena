import { dropPiece } from '../../engine/board';
import { checkWinner } from '../../engine/rules';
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
  findImmediateWinningColumns,
  getOpponent,
} from '../evaluation';
import { getCenterOrderedValidColumns } from '../move-ordering';

/**
 * Greedy AI:
 * 1. Always takes an immediate winning move if available.
 * 2. Otherwise blocks an opponent's immediate winning threat (detecting simultaneous threats).
 * 3. Otherwise picks the legal column with the highest 1-ply heuristic evaluation
 *    using deterministic center-first tie-breaking. When `config.blunderRate` is set (> 0),
 *    controlled imprecision may pick from the top half of non-critical moves.
 */
export function selectGreedyMove(
  board: Board,
  player: Player,
  config: AIConfig
): AIResult {
  validateAIConfig(config);
  const startTime = performance.now();

  if (checkWinner(board) !== null) {
    throw new AITerminalBoardError('Cannot select a move: game already has a winner');
  }

  const orderedCols = getCenterOrderedValidColumns(board);
  if (orderedCols.length === 0) {
    throw new AITerminalBoardError('Cannot select a move: board is full');
  }

  const moveScores: Record<number, number> = {};
  for (const col of orderedCols) {
    const drop = dropPiece(board, col, player);
    if (drop) {
      moveScores[col] = evaluateBoard(drop.board, player, config.weights, 1);
    }
  }

  const opponent = getOpponent(player);
  const immediateWins = findImmediateWinningColumns(board, player);
  const immediateBlocks = findImmediateWinningColumns(board, opponent);

  let selectedCol: number;
  let explanation: string;

  if (immediateWins.length > 0) {
    selectedCol = orderedCols.find((col) => immediateWins.includes(col))!;
    explanation = `Playing winning move in column ${selectedCol + 1}.`;
  } else if (immediateBlocks.length === 1) {
    selectedCol = immediateBlocks[0];
    explanation = `Blocking opponent's immediate winning threat in column ${selectedCol + 1}.`;
  } else if (immediateBlocks.length > 1) {
    const blockScores: Record<number, number> = {};
    for (const col of immediateBlocks) {
      blockScores[col] = moveScores[col];
    }
    selectedCol = selectBestColumnFromScores(blockScores);
    explanation = `Opponent has ${immediateBlocks.length} simultaneous winning threats (${immediateBlocks
      .map((c) => c + 1)
      .join(', ')}); blocking column ${selectedCol + 1} cannot prevent defeat.`;
  } else {
    const blunderRate = config.blunderRate ?? 0;
    const sortedEntries = Object.entries(moveScores)
      .map(([col, score]) => ({ column: Number(col), score }))
      .sort(compareCandidateMoves);

    if (
      blunderRate > 0 &&
      sortedEntries.length > 1 &&
      Math.random() < blunderRate
    ) {
      const topHalfCount = Math.max(2, Math.ceil(sortedEntries.length / 2));
      const topHalf = sortedEntries.slice(0, topHalfCount);
      const chosen = topHalf[Math.floor(Math.random() * topHalf.length)];
      selectedCol = chosen.column;
      explanation = `Selected alternative column ${selectedCol + 1} (score ${moveScores[selectedCol]}) with controlled Easy-mode variation.`;
    } else {
      selectedCol = sortedEntries[0].column;
      explanation = `Selected column ${selectedCol + 1} with highest 1-ply evaluation score (${moveScores[selectedCol]}).`;
    }
  }

  const selectedScore = moveScores[selectedCol];
  const executionTimeMs = performance.now() - startTime;

  return {
    column: selectedCol,
    score: selectedScore,
    stats: {
      nodesExplored: orderedCols.length,
      nodesPruned: 0,
      depthReached: 1,
      executionTimeMs,
      evaluationScore: selectedScore,
      moveScores,
      topMoves: buildTopMoves(moveScores),
    },
    explanation,
  };
}
