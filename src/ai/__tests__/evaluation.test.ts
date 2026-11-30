import { describe, expect, it } from 'vitest';
import { createBoard, dropPiece } from '../../engine/board';
import { BOARD_COLS, BOARD_ROWS } from '../../lib/constants';
import {
  computeMaxNonTerminalBound,
  DEFAULT_EVALUATION_WEIGHTS,
  PERSONALITY_PRESETS,
} from '../config';
import {
  evaluateBoard,
  evaluateHeuristic,
  evaluateTerminal,
  findImmediateWinningColumns,
} from '../evaluation';

describe('evaluateTerminal', () => {
  it('returns null on an empty or non-terminal board', () => {
    const board = createBoard();
    expect(evaluateTerminal(board, 1, DEFAULT_EVALUATION_WEIGHTS.win, 0)).toBeNull();
  });

  it('returns positive ply-adjusted win score for perspective and negative for opponent', () => {
    const board = createBoard();
    board[5][0] = 1;
    board[5][1] = 1;
    board[5][2] = 1;
    board[5][3] = 1;

    expect(evaluateTerminal(board, 1, 1_000_000, 3)).toBe(999_997);
    expect(evaluateTerminal(board, 2, 1_000_000, 3)).toBe(-999_997);
  });

  it('prefers faster wins (smaller depth) and slower losses', () => {
    const board = createBoard();
    board[5][0] = 1;
    board[5][1] = 1;
    board[5][2] = 1;
    board[5][3] = 1;

    const fastWin = evaluateTerminal(board, 1, 1_000_000, 1)!;
    const slowWin = evaluateTerminal(board, 1, 1_000_000, 5)!;
    expect(fastWin).toBeGreaterThan(slowWin);

    const fastLoss = evaluateTerminal(board, 2, 1_000_000, 1)!;
    const slowLoss = evaluateTerminal(board, 2, 1_000_000, 5)!;
    expect(slowLoss).toBeGreaterThan(fastLoss);
  });

  it('returns 0 for a drawn board', () => {
    const board = createBoard();
    const pattern = [
      [1, 1, 2, 1, 1, 2, 1],
      [2, 2, 1, 2, 2, 1, 2],
      [1, 1, 2, 1, 1, 2, 1],
      [2, 2, 1, 2, 2, 1, 2],
      [1, 1, 2, 1, 1, 2, 1],
      [2, 2, 1, 2, 2, 1, 2],
    ] as const;
    for (let r = 0; r < BOARD_ROWS; r++) {
      for (let c = 0; c < BOARD_COLS; c++) {
        board[r][c] = pattern[r][c];
      }
    }
    expect(evaluateTerminal(board, 1, 1_000_000, 42)).toBe(0);
    expect(evaluateTerminal(board, 2, 1_000_000, 42)).toBe(0);
  });
});

describe('evaluateHeuristic & evaluateBoard', () => {
  it('returns 0 on an empty board for both players', () => {
    const board = createBoard();
    expect(evaluateHeuristic(board, 1, DEFAULT_EVALUATION_WEIGHTS)).toBe(0);
    expect(evaluateHeuristic(board, 2, DEFAULT_EVALUATION_WEIGHTS)).toBe(0);
  });

  it('scores center column higher than edge column', () => {
    const centerBoard = dropPiece(createBoard(), 3, 1)!.board;
    const edgeBoard = dropPiece(createBoard(), 0, 1)!.board;

    const centerScore = evaluateBoard(centerBoard, 1, DEFAULT_EVALUATION_WEIGHTS);
    const edgeScore = evaluateBoard(edgeBoard, 1, DEFAULT_EVALUATION_WEIGHTS);
    expect(centerScore).toBeGreaterThan(edgeScore);
  });

  it('is strictly perspective-relative (symmetric inversion)', () => {
    let board = createBoard();
    board = dropPiece(board, 3, 1)!.board;
    board = dropPiece(board, 3, 1)!.board;
    board = dropPiece(board, 3, 1)!.board;
    board = dropPiece(board, 0, 2)!.board;

    const p1Score = evaluateHeuristic(board, 1, DEFAULT_EVALUATION_WEIGHTS);
    const p2Score = evaluateHeuristic(board, 2, DEFAULT_EVALUATION_WEIGHTS);
    expect(p1Score).toBeGreaterThan(0);
    expect(p2Score).toBeLessThan(0);
  });

  it('weights 3-in-a-row threats higher than 2-in-a-row and distinguishes personalities', () => {
    let twoBoard = createBoard();
    twoBoard = dropPiece(twoBoard, 1, 1)!.board;
    twoBoard = dropPiece(twoBoard, 2, 1)!.board;

    const threeBoard = dropPiece(twoBoard, 4, 1)!.board;
    expect(evaluateHeuristic(threeBoard, 1, DEFAULT_EVALUATION_WEIGHTS)).toBeGreaterThan(
      evaluateHeuristic(twoBoard, 1, DEFAULT_EVALUATION_WEIGHTS)
    );

    // Defensive personality penalizes opponent 3-in-a-row more heavily than aggressive
    const oppThree = threeBoard;
    const aggScore = evaluateHeuristic(oppThree, 2, PERSONALITY_PRESETS.aggressive);
    const defScore = evaluateHeuristic(oppThree, 2, PERSONALITY_PRESETS.defensive);
    expect(defScore).toBeLessThan(aggScore);
  });

  it('ensures terminal win at max depth (42) strictly dominates maxNonTerminalBound', () => {
    const board = createBoard();
    board[5][0] = 1;
    board[5][1] = 1;
    board[5][2] = 1;
    board[5][3] = 1;

    const terminalScore = evaluateBoard(board, 1, DEFAULT_EVALUATION_WEIGHTS, 42);
    const bound = computeMaxNonTerminalBound(DEFAULT_EVALUATION_WEIGHTS);
    expect(terminalScore).toBeGreaterThan(bound);
  });
});

describe('findImmediateWinningColumns', () => {
  it('finds all columns that complete 4-in-a-row immediately', () => {
    const board = createBoard();
    board[5][1] = 1;
    board[5][2] = 1;
    board[5][3] = 1;

    // Playing col 0 or col 4 completes horizontal 4-in-a-row
    expect(findImmediateWinningColumns(board, 1)).toEqual([0, 4]);
    expect(findImmediateWinningColumns(board, 2)).toEqual([]);
  });
});
