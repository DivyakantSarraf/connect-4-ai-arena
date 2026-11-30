import { BOARD_COLS } from '../lib/constants';
import type { GameState, MoveResult } from '../types/game';
import { createBoard, dropPiece } from './board';
import { getGameStatus } from './rules';

/** Creates a fresh Connect Four game state with Player 1 to move. */
export function createGame(): GameState {
  return {
    board: createBoard(),
    currentPlayer: 1,
    status: 'playing',
    winner: null,
    moveHistory: [],
    moveCount: 0,
  };
}

/** Returns true if a piece can legally be dropped into `col` in the current state. */
export function isValidMove(state: GameState, col: number): boolean {
  if (state.status !== 'playing') {
    return false;
  }
  if (col < 0 || col >= BOARD_COLS || !Number.isInteger(col)) {
    return false;
  }
  return state.board[0][col] === 0;
}

/**
 * Applies a move for the current player in `col` and returns the updated state.
 * Returns `null` if the move is illegal or the game has already ended.
 */
export function makeMove(state: GameState, col: number): MoveResult | null {
  if (!isValidMove(state, col)) {
    return null;
  }

  const drop = dropPiece(state.board, col, state.currentPlayer);
  if (!drop) {
    return null;
  }

  const { status, winner } = getGameStatus(drop.board);
  const nextPlayer =
    status === 'playing' ? (state.currentPlayer === 1 ? 2 : 1) : state.currentPlayer;

  const nextState: GameState = {
    board: drop.board,
    currentPlayer: nextPlayer,
    status,
    winner,
    moveHistory: [...state.moveHistory, col],
    moveCount: state.moveCount + 1,
  };

  return {
    state: nextState,
    row: drop.row,
    column: col,
  };
}
