import { getValidColumns } from '../engine/board';
import type { Board, Player } from '../types/game';
import { findImmediateWinningColumns, getOpponent } from './evaluation';

/**
 * Canonical center-first column order used for deterministic tie-breaking
 * and static move ordering on a 7-column board.
 */
export const CENTER_FIRST_ORDER: readonly number[] = [3, 2, 4, 1, 5, 0, 6];

/**
 * Returns legal columns ordered deterministically in center-first order.
 */
export function getCenterOrderedValidColumns(board: Board): number[] {
  const validSet = new Set(getValidColumns(board));
  return CENTER_FIRST_ORDER.filter((col) => validSet.has(col));
}

/**
 * Orders legal moves for search efficiency:
 * - When `moveOrdering` is false: returns legal columns in canonical `CENTER_FIRST_ORDER`.
 * - When `moveOrdering` is true: prioritizes immediate winning moves for `player`,
 *   followed by immediate blocking moves against the opponent, then remaining columns
 *   in `CENTER_FIRST_ORDER`.
 */
export function orderMoves(
  board: Board,
  player: Player,
  moveOrdering: boolean
): number[] {
  const baseOrder = getCenterOrderedValidColumns(board);
  if (!moveOrdering || baseOrder.length <= 1) {
    return baseOrder;
  }

  const winningSet = new Set(findImmediateWinningColumns(board, player));
  const blockingSet = new Set(findImmediateWinningColumns(board, getOpponent(player)));

  const wins: number[] = [];
  const blocks: number[] = [];
  const rest: number[] = [];

  for (const col of baseOrder) {
    if (winningSet.has(col)) {
      wins.push(col);
    } else if (blockingSet.has(col)) {
      blocks.push(col);
    } else {
      rest.push(col);
    }
  }

  return [...wins, ...blocks, ...rest];
}
