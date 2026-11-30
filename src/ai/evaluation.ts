import { dropPiece, getValidColumns, isBoardFull } from '../engine/board';
import { checkWinner } from '../engine/rules';
import { BOARD_COLS, BOARD_ROWS, WIN_LENGTH } from '../lib/constants';
import type { EvaluationWeights } from '../types/ai';
import type { Board, CellCoord, Player } from '../types/game';

/** Precomputed 69 four-cell windows on the 6x7 board (horizontal, vertical, diagonal). */
const WINDOWS: ReadonlyArray<readonly [CellCoord, CellCoord, CellCoord, CellCoord]> =
  (() => {
    const result: Array<readonly [CellCoord, CellCoord, CellCoord, CellCoord]> = [];
    const directions: ReadonlyArray<readonly [number, number]> = [
      [0, 1],
      [1, 0],
      [1, 1],
      [-1, 1],
    ];

    for (let row = 0; row < BOARD_ROWS; row++) {
      for (let col = 0; col < BOARD_COLS; col++) {
        for (const [dRow, dCol] of directions) {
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
          result.push([
            { row, col },
            { row: row + dRow, col: col + dCol },
            { row: row + dRow * 2, col: col + dCol * 2 },
            { row: row + dRow * 3, col: col + dCol * 3 },
          ]);
        }
      }
    }
    return result;
  })();

/** Returns the opposing player. */
export function getOpponent(player: Player): Player {
  return player === 1 ? 2 : 1;
}

/**
 * Evaluates terminal board states (win/loss/draw) relative to `perspective`,
 * adjusting winning/losing magnitudes by `depth` so faster wins and slower losses
 * are preferred. Returns `null` if the game is still in progress.
 */
export function evaluateTerminal(
  board: Board,
  perspective: Player,
  winWeight: number,
  depth = 0
): number | null {
  const win = checkWinner(board);
  if (win !== null) {
    const adjusted = winWeight - depth;
    return win.winner === perspective ? adjusted : -adjusted;
  }
  if (isBoardFull(board)) {
    return 0;
  }
  return null;
}

/**
 * Evaluates a non-terminal board position strictly from `perspective`'s point of view.
 * Positive values favor `perspective`; negative values favor the opponent.
 */
export function evaluateHeuristic(
  board: Board,
  perspective: Player,
  weights: EvaluationWeights
): number {
  const opponent = getOpponent(perspective);
  let score = 0;

  // Center and adjacent-center positional control
  const centerCol = Math.floor(BOARD_COLS / 2); // col 3
  for (let row = 0; row < BOARD_ROWS; row++) {
    const centerCell = board[row][centerCol];
    if (centerCell === perspective) score += weights.centerColumn;
    else if (centerCell === opponent) score -= weights.centerColumn;

    const leftCell = board[row][centerCol - 1];
    if (leftCell === perspective) score += weights.adjacentCenter;
    else if (leftCell === opponent) score -= weights.adjacentCenter;

    const rightCell = board[row][centerCol + 1];
    if (rightCell === perspective) score += weights.adjacentCenter;
    else if (rightCell === opponent) score -= weights.adjacentCenter;
  }

  // Sliding 4-cell window threat evaluation
  for (const window of WINDOWS) {
    let ownCount = 0;
    let oppCount = 0;
    let emptyCount = 0;

    for (let i = 0; i < 4; i++) {
      const cell = board[window[i].row][window[i].col];
      if (cell === perspective) ownCount++;
      else if (cell === opponent) oppCount++;
      else emptyCount++;
    }

    if (ownCount === 3 && emptyCount === 1) {
      score += weights.threeInRowOpen;
    } else if (ownCount === 2 && emptyCount === 2) {
      score += weights.twoInRowOpen;
    } else if (oppCount === 3 && emptyCount === 1) {
      score += weights.opponentThreeOpen;
    } else if (oppCount === 2 && emptyCount === 2) {
      score += weights.opponentTwoOpen;
    }
  }

  return score;
}

/**
 * Evaluates any board position from `perspective`'s point of view.
 * Checks terminal states first (with optional `depth`), falling back to `evaluateHeuristic`.
 */
export function evaluateBoard(
  board: Board,
  perspective: Player,
  weights: EvaluationWeights,
  depth = 0
): number {
  const terminal = evaluateTerminal(board, perspective, weights.win, depth);
  if (terminal !== null) {
    return terminal;
  }
  return evaluateHeuristic(board, perspective, weights);
}

/**
 * Returns all legal columns that immediately result in a 4-in-a-row win for `player`.
 */
export function findImmediateWinningColumns(board: Board, player: Player): number[] {
  const validCols = getValidColumns(board);
  const winningCols: number[] = [];

  for (const col of validCols) {
    const drop = dropPiece(board, col, player);
    if (drop && checkWinner(drop.board)?.winner === player) {
      winningCols.push(col);
    }
  }

  return winningCols;
}
