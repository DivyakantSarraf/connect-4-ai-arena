import { describe, expect, it } from 'vitest';
import { createBoard, dropPiece } from '../../engine/board';
import { BOARD_COLS, BOARD_ROWS } from '../../lib/constants';
import { AITerminalBoardError } from '../../types/ai';
import { createAIConfig } from '../config';
import { selectGreedyMove } from '../strategies/greedy';
import { selectRandomMove } from '../strategies/random';

function createFullDrawBoard() {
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
  return board;
}

describe('Random AI (selectRandomMove)', () => {
  it('selects a legal column when only one column remains open', () => {
    const board = createFullDrawBoard();
    // Clear top cell of column 5 only
    board[0][5] = 0;

    const config = createAIConfig({ algorithm: 'random', seed: 42 });
    const result = selectRandomMove(board, 1, config);

    expect(result.column).toBe(5);
    expect(result.stats.depthReached).toBe(0);
    expect(result.stats.nodesPruned).toBe(0);
  });

  it('produces identical results for identical seeds (deterministic)', () => {
    const board = createBoard();
    const configA = createAIConfig({ algorithm: 'random', seed: 12345 });
    const configB = createAIConfig({ algorithm: 'random', seed: 12345 });

    const resA = selectRandomMove(board, 1, configA);
    const resB = selectRandomMove(board, 1, configB);
    expect(resA.column).toBe(resB.column);
  });

  it('operates unseeded using Math.random when seed is undefined', () => {
    const board = createBoard();
    const config = createAIConfig({ algorithm: 'random' });
    expect(config.seed).toBeUndefined();

    const result = selectRandomMove(board, 1, config);
    expect(result.column).toBeGreaterThanOrEqual(0);
    expect(result.column).toBeLessThan(BOARD_COLS);
    expect(result.stats.nodesExplored).toBe(1);
    expect(result.stats.depthReached).toBe(0);
  });

  it('throws AITerminalBoardError on a full board or already-won board', () => {
    const config = createAIConfig({ algorithm: 'random', seed: 1 });
    expect(() => selectRandomMove(createFullDrawBoard(), 1, config)).toThrow(
      AITerminalBoardError
    );

    const wonBoard = createBoard();
    wonBoard[5][0] = 1;
    wonBoard[5][1] = 1;
    wonBoard[5][2] = 1;
    wonBoard[5][3] = 1;
    expect(() => selectRandomMove(wonBoard, 2, config)).toThrow(AITerminalBoardError);
  });
});

describe('Greedy AI (selectGreedyMove)', () => {
  const greedyConfig = createAIConfig({ algorithm: 'greedy' });

  it('selects center column (3) on an empty board via heuristic + tie-breaking', () => {
    const result = selectGreedyMove(createBoard(), 1, greedyConfig);
    expect(result.column).toBe(3);
    expect(result.stats.depthReached).toBe(1);
    expect(result.stats.nodesExplored).toBe(7);
    expect(result.stats.topMoves).toHaveLength(3);
  });

  it('prioritizes its own immediate winning move over blocking an opponent win', () => {
    const board = createBoard();
    // P1 can win immediately in col 0
    board[5][0] = 1;
    board[4][0] = 1;
    board[3][0] = 1;
    // P2 also threatens immediate win in col 6
    board[5][6] = 2;
    board[4][6] = 2;
    board[3][6] = 2;

    const result = selectGreedyMove(board, 1, greedyConfig);
    expect(result.column).toBe(0);
    expect(result.explanation.toLowerCase()).toContain('winning');
  });

  it('blocks an opponent immediate winning move when no own win exists', () => {
    const board = createBoard();
    // P2 threatens vertical win in col 5
    board[5][5] = 2;
    board[4][5] = 2;
    board[3][5] = 2;

    const result = selectGreedyMove(board, 1, greedyConfig);
    expect(result.column).toBe(5);
    expect(result.explanation.toLowerCase()).toContain('blocking');
  });

  it('detects simultaneous opponent winning threats and blocks one safely', () => {
    const board = createBoard();
    // P2 has open-ended 3-in-a-row on bottom row (cols 1,2,3) -> threatens col 0 AND col 4
    board[5][1] = 2;
    board[5][2] = 2;
    board[5][3] = 2;

    const result = selectGreedyMove(board, 1, greedyConfig);
    expect([0, 4]).toContain(result.column);
    expect(result.explanation.toLowerCase()).toContain('simultaneous');
  });

  it('handles positions where blocking is impossible at 1-ply without crashing', () => {
    // P2 has an open 3-in-a-row on row 4 (cols 1,2,3) with row 5 empty at cols 0 and 4.
    // Neither col 0 nor col 4 lands on row 4 yet, so no 1-ply immediate block exists;
    // Greedy must still return a valid legal column.
    let board = createBoard();
    board = dropPiece(board, 1, 1)!.board;
    board = dropPiece(board, 2, 1)!.board;
    board = dropPiece(board, 3, 1)!.board;
    board[4][1] = 2;
    board[4][2] = 2;
    board[4][3] = 2;

    const result = selectGreedyMove(board, 1, greedyConfig);
    expect(result.column).toBeGreaterThanOrEqual(0);
    expect(result.column).toBeLessThanOrEqual(6);
  });

  it('throws AITerminalBoardError on terminal or full boards', () => {
    expect(() => selectGreedyMove(createFullDrawBoard(), 1, greedyConfig)).toThrow(
      AITerminalBoardError
    );

    const wonBoard = createBoard();
    wonBoard[5][0] = 2;
    wonBoard[5][1] = 2;
    wonBoard[5][2] = 2;
    wonBoard[5][3] = 2;
    expect(() => selectGreedyMove(wonBoard, 1, greedyConfig)).toThrow(
      AITerminalBoardError
    );
  });

  it('preserves immediate wins and blocks even when blunderRate is enabled', () => {
    const blunderConfig = createAIConfig({
      algorithm: 'greedy',
      maxDepth: 1,
      blunderRate: 0.5,
    });

    const winBoard = createBoard();
    winBoard[5][0] = 1;
    winBoard[4][0] = 1;
    winBoard[3][0] = 1;
    for (let i = 0; i < 10; i++) {
      expect(selectGreedyMove(winBoard, 1, blunderConfig).column).toBe(0);
    }

    const blockBoard = createBoard();
    blockBoard[5][5] = 2;
    blockBoard[4][5] = 2;
    blockBoard[3][5] = 2;
    for (let i = 0; i < 10; i++) {
      expect(selectGreedyMove(blockBoard, 1, blunderConfig).column).toBe(5);
    }
  });
});
