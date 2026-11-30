import { describe, expect, it } from 'vitest';
import { createGame, isValidMove, makeMove } from '../game';

describe('createGame', () => {
  it('starts with Player 1, playing status, empty history, and moveCount 0', () => {
    const game = createGame();
    expect(game.currentPlayer).toBe(1);
    expect(game.status).toBe('playing');
    expect(game.winner).toBeNull();
    expect(game.moveHistory).toEqual([]);
    expect(game.moveCount).toBe(0);
  });
});

describe('makeMove', () => {
  it('places a piece, records history, increments moveCount, and switches to Player 2', () => {
    const game = createGame();
    const result = makeMove(game, 3);
    expect(result).not.toBeNull();
    expect(result!.row).toBe(5);
    expect(result!.column).toBe(3);
    expect(result!.state.board[5][3]).toBe(1);
    expect(result!.state.currentPlayer).toBe(2);
    expect(result!.state.moveHistory).toEqual([3]);
    expect(result!.state.moveCount).toBe(1);
  });

  it('does not mutate the input game state', () => {
    const game = createGame();
    makeMove(game, 3);
    expect(game.board[5][3]).toBe(0);
    expect(game.currentPlayer).toBe(1);
    expect(game.moveHistory).toEqual([]);
    expect(game.moveCount).toBe(0);
  });

  it('returns null for out-of-range columns (-1 and 7)', () => {
    const game = createGame();
    expect(makeMove(game, -1)).toBeNull();
    expect(makeMove(game, 7)).toBeNull();
  });

  it('returns null for a full column', () => {
    let game = createGame();
    for (let i = 0; i < 6; i++) {
      game = makeMove(game, 0)!.state;
    }
    expect(makeMove(game, 0)).toBeNull();
  });

  it('detects a winning move, sets status to won, and blocks further moves', () => {
    let game = createGame();
    // P1: col 0, P2: col 6, P1: col 1, P2: col 6, P1: col 2, P2: col 6, P1: col 3 (wins)
    const sequence = [0, 6, 1, 6, 2, 6, 3];
    for (const col of sequence) {
      game = makeMove(game, col)!.state;
    }
    expect(game.status).toBe('won');
    expect(game.winner?.winner).toBe(1);
    expect(game.winner?.cells).toHaveLength(4);
    expect(makeMove(game, 4)).toBeNull();
  });

  it('detects a draw when all 42 cells fill without a winner', () => {
    let game = createGame();
    // Play a known draw-producing sequence across 7 columns
    // Pattern per pair of columns (0,1), (2,3), (4,5), and column 6:
    // Fill cols 0..5 in 3-high blocks then flip so no 4-in-a-row occurs:
    const moves = [
      // Cols 0 & 1 bottom 3 rows: P1 in 0, P2 in 1 -> repeat 3 times
      0, 1, 0, 1, 0, 1,
      // Cols 2 & 3 bottom 3 rows: P1 in 2, P2 in 3 -> repeat 3 times
      2, 3, 2, 3, 2, 3,
      // Cols 4 & 5 bottom 3 rows: P1 in 4, P2 in 5 -> repeat 3 times
      4, 5, 4, 5, 4, 5,
      // Col 6 bottom 3 rows: P1, P2, P1
      6, 6, 6,
      // Now flip parity for top 3 rows!
      // P2 goes first here (move 21 was P1 in col 6)
      0, 1, 0, 1, 0, 1,
      2, 3, 2, 3, 2, 3,
      4, 5, 4, 5, 4, 5,
      // Col 6 top 3 rows: P2, P1, P2
      6, 6, 6,
    ];
    for (const col of moves) {
      const res = makeMove(game, col);
      expect(res).not.toBeNull();
      game = res!.state;
      if (game.status !== 'playing') break;
    }
    expect(game.moveCount).toBe(42);
    expect(game.status).toBe('draw');
    expect(game.winner).toBeNull();
    expect(makeMove(game, 0)).toBeNull();
  });
});

describe('isValidMove', () => {
  it('returns true for valid columns on an active game', () => {
    const game = createGame();
    expect(isValidMove(game, 0)).toBe(true);
    expect(isValidMove(game, 6)).toBe(true);
  });

  it('returns false for out-of-range columns', () => {
    const game = createGame();
    expect(isValidMove(game, -1)).toBe(false);
    expect(isValidMove(game, 7)).toBe(false);
  });

  it('returns false for full columns and finished games', () => {
    let game = createGame();
    for (let i = 0; i < 6; i++) {
      game = makeMove(game, 0)!.state;
    }
    expect(isValidMove(game, 0)).toBe(false);

    let wonGame = createGame();
    for (const col of [0, 6, 1, 6, 2, 6, 3]) {
      wonGame = makeMove(wonGame, col)!.state;
    }
    expect(isValidMove(wonGame, 4)).toBe(false);
  });
});
