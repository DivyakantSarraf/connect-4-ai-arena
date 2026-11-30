import { BOARD_COLS, BOARD_ROWS, WIN_LENGTH } from '../lib/constants';
import type { Board, CellCoord, GameStatus, WinResult } from '../types/game';
import { isBoardFull } from './board';

/**
 * Four unit direction vectors covering horizontal, vertical,
 * descending diagonal (\), and ascending diagonal (/).
 */
const WIN_DIRECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [1, 0],
  [1, 1],
  [-1, 1],
];

/**
 * Scans the board for 4-in-a-row in any direction.
 * Returns the winning player and the 4 cell coordinates, or `null` if none.
 */
export function checkWinner(board: Board): WinResult | null {
  for (let row = 0; row < BOARD_ROWS; row++) {
    for (let col = 0; col < BOARD_COLS; col++) {
      const cell = board[row][col];
      if (cell === 0) continue;

      for (const [dRow, dCol] of WIN_DIRECTIONS) {
        const endRow = row + dRow * (WIN_LENGTH - 1);
        const endCol = col + dCol * (WIN_LENGTH - 1);

        if (
          endRow < 0 ||
          endRow >= BOARD_ROWS ||
          endCol < 0 ||
          endCol >= BOARD_COLS
        ) {
          continue;
        }

        const cells: CellCoord[] = [{ row, col }];
        let matched = true;

        for (let step = 1; step < WIN_LENGTH; step++) {
          const r = row + dRow * step;
          const c = col + dCol * step;
          if (board[r][c] !== cell) {
            matched = false;
            break;
          }
          cells.push({ row: r, col: c });
        }

        if (matched) {
          return { winner: cell, cells };
        }
      }
    }
  }

  return null;
}

/** Returns true when the board is completely full and neither player has won. */
export function checkDraw(board: Board): boolean {
  return isBoardFull(board) && checkWinner(board) === null;
}

/** Evaluates the current board and returns the overall game status and winner. */
export function getGameStatus(board: Board): {
  status: GameStatus;
  winner: WinResult | null;
} {
  const winner = checkWinner(board);
  if (winner !== null) {
    return { status: 'won', winner };
  }
  if (isBoardFull(board)) {
    return { status: 'draw', winner: null };
  }
  return { status: 'playing', winner: null };
}
