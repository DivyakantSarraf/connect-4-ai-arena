import { describe, expect, it } from 'vitest';
import {
  cloneBoard,
  createBoard,
  dropPiece,
  getValidColumns,
  isBoardFull,
} from '../board';
import { BOARD_COLS, BOARD_ROWS } from '../../lib/constants';

describe('createBoard', () => {
  it('returns a 6x7 grid of zeros', () => {
    const board = createBoard();
    expect(board).toHaveLength(BOARD_ROWS);
    for (const row of board) {
      expect(row).toHaveLength(BOARD_COLS);
      expect(row.every((cell) => cell === 0)).toBe(true);
    }
  });

  it('creates independent row arrays so modifying one does not affect others', () => {
    const board = createBoard();
    board[0][0] = 1;
    expect(board[1][0]).toBe(0);
    expect(board[5][0]).toBe(0);
  });
});

describe('cloneBoard', () => {
  it('produces an independent deep copy', () => {
    const board = createBoard();
    board[5][3] = 1;
    const copy = cloneBoard(board);
    copy[5][3] = 2;
    expect(board[5][3]).toBe(1);
    expect(copy[5][3]).toBe(2);
  });
});

describe('dropPiece', () => {
  it('places a piece at row 5 (bottom) on an empty column', () => {
    const board = createBoard();
    const result = dropPiece(board, 3, 1);
    expect(result).not.toBeNull();
    expect(result!.row).toBe(5);
    expect(result!.board[5][3]).toBe(1);
  });

  it('stacks pieces correctly in the same column', () => {
    let board = createBoard();
    const r1 = dropPiece(board, 2, 1)!;
    board = r1.board;
    const r2 = dropPiece(board, 2, 2)!;
    expect(r2.row).toBe(4);
    expect(r2.board[5][2]).toBe(1);
    expect(r2.board[4][2]).toBe(2);
  });

  it('returns null when the column is full (6 pieces)', () => {
    let board = createBoard();
    for (let i = 0; i < BOARD_ROWS; i++) {
      const res = dropPiece(board, 0, i % 2 === 0 ? 1 : 2);
      expect(res).not.toBeNull();
      board = res!.board;
    }
    expect(dropPiece(board, 0, 1)).toBeNull();
  });

  it('returns null for out-of-range columns', () => {
    const board = createBoard();
    expect(dropPiece(board, -1, 1)).toBeNull();
    expect(dropPiece(board, 7, 1)).toBeNull();
  });

  it('does not mutate the original board', () => {
    const board = createBoard();
    const result = dropPiece(board, 4, 2);
    expect(result).not.toBeNull();
    expect(board[5][4]).toBe(0);
  });
});

describe('getValidColumns', () => {
  it('returns [0, 1, 2, 3, 4, 5, 6] on an empty board', () => {
    expect(getValidColumns(createBoard())).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('excludes full columns', () => {
    let board = createBoard();
    for (let i = 0; i < BOARD_ROWS; i++) {
      board = dropPiece(board, 3, 1)!.board;
    }
    expect(getValidColumns(board)).toEqual([0, 1, 2, 4, 5, 6]);
  });

  it('returns an empty array when the board is completely full', () => {
    const board = createBoard();
    for (let r = 0; r < BOARD_ROWS; r++) {
      for (let c = 0; c < BOARD_COLS; c++) {
        board[r][c] = 1;
      }
    }
    expect(getValidColumns(board)).toEqual([]);
  });
});

describe('isBoardFull', () => {
  it('returns false on an empty board', () => {
    expect(isBoardFull(createBoard())).toBe(false);
  });

  it('returns false on a partially filled board', () => {
    const board = dropPiece(createBoard(), 0, 1)!.board;
    expect(isBoardFull(board)).toBe(false);
  });

  it('returns true when all 42 cells are filled', () => {
    const board = createBoard();
    for (let r = 0; r < BOARD_ROWS; r++) {
      for (let c = 0; c < BOARD_COLS; c++) {
        board[r][c] = (r + c) % 2 === 0 ? 1 : 2;
      }
    }
    expect(isBoardFull(board)).toBe(true);
  });
});
