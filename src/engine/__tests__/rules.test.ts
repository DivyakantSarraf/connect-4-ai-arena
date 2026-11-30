import { describe, expect, it } from 'vitest';
import { createBoard } from '../board';
import { checkDraw, checkWinner, getGameStatus } from '../rules';
import type { Board } from '../../types/game';

/** Helper to construct a board from a 6-row string representation. */
function boardFromPattern(rows: string[]): Board {
  return rows.map((row) =>
    row
      .trim()
      .split(/\s+/)
      .map((cell) => (cell === '1' ? 1 : cell === '2' ? 2 : 0))
  );
}

describe('checkWinner — horizontal', () => {
  it('detects 4-in-a-row starting at column 0', () => {
    const board = createBoard();
    board[5][0] = 1;
    board[5][1] = 1;
    board[5][2] = 1;
    board[5][3] = 1;
    const result = checkWinner(board);
    expect(result).toEqual({
      winner: 1,
      cells: [
        { row: 5, col: 0 },
        { row: 5, col: 1 },
        { row: 5, col: 2 },
        { row: 5, col: 3 },
      ],
    });
  });

  it('detects 4-in-a-row starting at column 3 (right edge)', () => {
    const board = createBoard();
    board[5][3] = 2;
    board[5][4] = 2;
    board[5][5] = 2;
    board[5][6] = 2;
    const result = checkWinner(board);
    expect(result?.winner).toBe(2);
    expect(result?.cells).toEqual([
      { row: 5, col: 3 },
      { row: 5, col: 4 },
      { row: 5, col: 5 },
      { row: 5, col: 6 },
    ]);
  });

  it('detects 4-in-a-row in a middle row', () => {
    const board = createBoard();
    board[2][1] = 1;
    board[2][2] = 1;
    board[2][3] = 1;
    board[2][4] = 1;
    const result = checkWinner(board);
    expect(result?.winner).toBe(1);
    expect(result?.cells).toHaveLength(4);
  });
});

describe('checkWinner — vertical', () => {
  it('detects 4-in-a-column in leftmost column', () => {
    const board = createBoard();
    board[5][0] = 1;
    board[4][0] = 1;
    board[3][0] = 1;
    board[2][0] = 1;
    const result = checkWinner(board);
    expect(result).toEqual({
      winner: 1,
      cells: [
        { row: 2, col: 0 },
        { row: 3, col: 0 },
        { row: 4, col: 0 },
        { row: 5, col: 0 },
      ],
    });
  });

  it('detects 4-in-a-column in a middle column at top', () => {
    const board = createBoard();
    board[0][4] = 2;
    board[1][4] = 2;
    board[2][4] = 2;
    board[3][4] = 2;
    const result = checkWinner(board);
    expect(result?.winner).toBe(2);
    expect(result?.cells).toEqual([
      { row: 0, col: 4 },
      { row: 1, col: 4 },
      { row: 2, col: 4 },
      { row: 3, col: 4 },
    ]);
  });
});

describe('checkWinner — diagonal', () => {
  it('detects bottom-left to top-right diagonal (/)', () => {
    const board = createBoard();
    board[5][1] = 1;
    board[4][2] = 1;
    board[3][3] = 1;
    board[2][4] = 1;
    const result = checkWinner(board);
    expect(result?.winner).toBe(1);
    expect(result?.cells).toEqual([
      { row: 5, col: 1 },
      { row: 4, col: 2 },
      { row: 3, col: 3 },
      { row: 2, col: 4 },
    ]);
  });

  it('detects top-left to bottom-right diagonal (\\)', () => {
    const board = createBoard();
    board[1][2] = 2;
    board[2][3] = 2;
    board[3][4] = 2;
    board[4][5] = 2;
    const result = checkWinner(board);
    expect(result?.winner).toBe(2);
    expect(result?.cells).toEqual([
      { row: 1, col: 2 },
      { row: 2, col: 3 },
      { row: 3, col: 4 },
      { row: 4, col: 5 },
    ]);
  });
});

describe('checkWinner — no winner', () => {
  it('returns null on an empty board', () => {
    expect(checkWinner(createBoard())).toBeNull();
  });

  it('returns null for 3-in-a-row', () => {
    const board = createBoard();
    board[5][0] = 1;
    board[5][1] = 1;
    board[5][2] = 1;
    expect(checkWinner(board)).toBeNull();
  });

  it('returns null for mixed pieces in a line', () => {
    const board = createBoard();
    board[5][0] = 1;
    board[5][1] = 1;
    board[5][2] = 2;
    board[5][3] = 1;
    expect(checkWinner(board)).toBeNull();
  });
});

describe('checkDraw & getGameStatus', () => {
  const drawBoard = boardFromPattern([
    '1 1 2 1 1 2 1',
    '2 2 1 2 2 1 2',
    '1 1 2 1 1 2 1',
    '2 2 1 2 2 1 2',
    '1 1 2 1 1 2 1',
    '2 2 1 2 2 1 2',
  ]);

  it('returns false for checkDraw on an empty board', () => {
    expect(checkDraw(createBoard())).toBe(false);
  });

  it('returns true for checkDraw on a full board with no winner', () => {
    expect(checkWinner(drawBoard)).toBeNull();
    expect(checkDraw(drawBoard)).toBe(true);
  });

  it('returns false for checkDraw on a full board that has a winner', () => {
    const wonFullBoard = boardFromPattern([
      '1 1 1 1 2 1 2',
      '2 2 1 2 2 1 2',
      '1 1 2 1 1 2 1',
      '2 2 1 2 2 1 2',
      '1 1 2 1 1 2 1',
      '2 2 1 2 2 1 2',
    ]);
    expect(checkWinner(wonFullBoard)?.winner).toBe(1);
    expect(checkDraw(wonFullBoard)).toBe(false);
    expect(getGameStatus(wonFullBoard).status).toBe('won');
  });

  it('getGameStatus returns playing on an active board', () => {
    expect(getGameStatus(createBoard())).toEqual({
      status: 'playing',
      winner: null,
    });
  });

  it('getGameStatus returns draw on a drawn board', () => {
    expect(getGameStatus(drawBoard)).toEqual({
      status: 'draw',
      winner: null,
    });
  });
});
