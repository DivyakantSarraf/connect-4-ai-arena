import { describe, expect, it } from 'vitest';
import { createBoard, dropPiece } from '../../engine/board';
import { BOARD_ROWS } from '../../lib/constants';
import { CENTER_FIRST_ORDER, orderMoves } from '../move-ordering';

describe('orderMoves', () => {
  it('orders an empty board in canonical center-first order [3, 2, 4, 1, 5, 0, 6]', () => {
    const board = createBoard();
    expect(orderMoves(board, 1, false)).toEqual([...CENTER_FIRST_ORDER]);
    expect(orderMoves(board, 1, true)).toEqual([...CENTER_FIRST_ORDER]);
  });

  it('excludes full columns while preserving center-first order', () => {
    let board = createBoard();
    for (let i = 0; i < BOARD_ROWS; i++) {
      board = dropPiece(board, 3, 1)!.board;
    }
    expect(orderMoves(board, 1, false)).toEqual([2, 4, 1, 5, 0, 6]);
  });

  it('places immediate winning moves before blocking moves and rest when moveOrdering is true', () => {
    const board = createBoard();
    // P1 can win immediately at col 0 (vertical or horizontal)
    board[5][0] = 1;
    board[4][0] = 1;
    board[3][0] = 1;
    // P2 threatens immediate win at col 6
    board[5][6] = 2;
    board[4][6] = 2;
    board[3][6] = 2;

    const ordered = orderMoves(board, 1, true);
    expect(ordered[0]).toBe(0); // Immediate win first
    expect(ordered[1]).toBe(6); // Immediate block second
    expect(ordered.slice(2)).toEqual([3, 2, 4, 1, 5]);
  });

  it('keeps static center-first order when moveOrdering is false', () => {
    const board = createBoard();
    board[5][0] = 1;
    board[4][0] = 1;
    board[3][0] = 1;

    expect(orderMoves(board, 1, false)).toEqual([3, 2, 4, 1, 5, 0, 6]);
  });
});
