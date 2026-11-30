import { BOARD_COLS, BOARD_ROWS } from '../lib/constants';
import type { Board, Player } from '../types/game';

/** Creates an empty 6x7 Connect Four board filled with zeros. */
export function createBoard(): Board {
  return Array.from({ length: BOARD_ROWS }, () =>
    Array<0>(BOARD_COLS).fill(0)
  );
}

/** Returns an independent deep copy of the given board. */
export function cloneBoard(board: Board): Board {
  return board.map((row) => [...row]);
}

/**
 * Drops a player's piece into the lowest available row of `col`.
 * Returns the new board and landing row, or `null` if `col` is out of range or full.
 */
export function dropPiece(
  board: Board,
  col: number,
  player: Player
): { board: Board; row: number } | null {
  if (col < 0 || col >= BOARD_COLS || !Number.isInteger(col)) {
    return null;
  }

  for (let row = BOARD_ROWS - 1; row >= 0; row--) {
    if (board[row][col] === 0) {
      const nextBoard = cloneBoard(board);
      nextBoard[row][col] = player;
      return { board: nextBoard, row };
    }
  }

  return null;
}

/** Returns the indices of all columns that have at least one empty cell. */
export function getValidColumns(board: Board): number[] {
  const valid: number[] = [];
  for (let col = 0; col < BOARD_COLS; col++) {
    if (board[0][col] === 0) {
      valid.push(col);
    }
  }
  return valid;
}

/** Returns true if every cell on the board is occupied. */
export function isBoardFull(board: Board): boolean {
  return board[0].every((cell) => cell !== 0);
}
