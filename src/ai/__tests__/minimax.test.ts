import { describe, expect, it } from 'vitest';
import { createBoard, dropPiece } from '../../engine/board';
import { BOARD_COLS, BOARD_ROWS } from '../../lib/constants';
import { AITerminalBoardError } from '../../types/ai';
import { createAIConfig } from '../config';
import { selectAlphaBetaMove, selectMinimaxMove } from '../strategies/minimax';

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

describe('Minimax & Alpha-Beta tactical & edge-case tests', () => {
  const mmConfig = createAIConfig({ algorithm: 'minimax', maxDepth: 4 });
  const abConfig = createAIConfig({ algorithm: 'alpha-beta', maxDepth: 4 });

  it('finds an immediate winning move', () => {
    const board = createBoard();
    board[5][0] = 1;
    board[5][1] = 1;
    board[5][2] = 1;

    const mm = selectMinimaxMove(board, 1, mmConfig);
    const ab = selectAlphaBetaMove(board, 1, abConfig);

    expect(mm.column).toBe(3);
    expect(ab.column).toBe(3);
    expect(mm.score).toBe(mmConfig.weights.win - 1);
    expect(ab.score).toBe(abConfig.weights.win - 1);
  });

  it('blocks an immediate opponent winning threat', () => {
    const board = createBoard();
    board[5][5] = 2;
    board[4][5] = 2;
    board[3][5] = 2;

    const mm = selectMinimaxMove(board, 1, mmConfig);
    const ab = selectAlphaBetaMove(board, 1, abConfig);

    expect(mm.column).toBe(5);
    expect(ab.column).toBe(5);
  });

  it('finds a forced two-ply win / open-three trap', () => {
    // P1 has pieces at col 2 and col 3 on bottom row, with cols 1 and 4 empty.
    // Playing col 4 (or col 1) creates an unstoppable open 3-in-a-row if P2 cannot block both.
    // Even stronger: P1 has col 2, col 3 and P2 is far away at col 6.
    // At depth 3+, P1 playing col 1 or col 4 creates two threats -> guaranteed win in 3 plies!
    let board = createBoard();
    board = dropPiece(board, 2, 1)!.board;
    board = dropPiece(board, 3, 1)!.board;
    board = dropPiece(board, 6, 2)!.board;
    board = dropPiece(board, 6, 2)!.board;

    const mm = selectMinimaxMove(board, 1, mmConfig);
    const ab = selectAlphaBetaMove(board, 1, abConfig);

    // Playing col 4 or col 1 creates a forced 2-move win (score = win - 3)
    expect([1, 4]).toContain(mm.column);
    expect([1, 4]).toContain(ab.column);
    expect(mm.score).toBe(mmConfig.weights.win - 3);
    expect(ab.score).toBe(abConfig.weights.win - 3);
  });

  it('prefers a faster win (1-ply) over a slower win (3-ply)', () => {
    const board = createBoard();
    // P1 can win immediately in col 0 (vertical: rows 5,4,3 filled)
    board[5][0] = 1;
    board[4][0] = 1;
    board[3][0] = 1;
    // Block col 1 so col 0 cannot connect horizontally with cols 3,4
    board[5][1] = 2;
    // P1 also has a slower 3-ply threat at cols 3,4 (with 2 and 5 open)
    board[5][3] = 1;
    board[5][4] = 1;

    const ab = selectAlphaBetaMove(board, 1, abConfig);
    expect(ab.column).toBe(0);
    expect(ab.score).toBe(abConfig.weights.win - 1);
  });

  it('handles single legal column positions cleanly', () => {
    const board = createFullDrawBoard();
    // Column 5 originally held Player 2; clearing it and playing as Player 2 restores the draw board
    board[0][5] = 0;

    const mm = selectMinimaxMove(board, 2, mmConfig);
    const ab = selectAlphaBetaMove(board, 2, abConfig);

    expect(mm.column).toBe(5);
    expect(ab.column).toBe(5);
    expect(ab.score).toBe(0);
  });

  it('throws AITerminalBoardError on already-won or full boards', () => {
    expect(() => selectMinimaxMove(createFullDrawBoard(), 1, mmConfig)).toThrow(
      AITerminalBoardError
    );
    expect(() => selectAlphaBetaMove(createFullDrawBoard(), 1, abConfig)).toThrow(
      AITerminalBoardError
    );

    const wonBoard = createBoard();
    wonBoard[5][0] = 1;
    wonBoard[5][1] = 1;
    wonBoard[5][2] = 1;
    wonBoard[5][3] = 1;
    expect(() => selectMinimaxMove(wonBoard, 2, mmConfig)).toThrow(AITerminalBoardError);
    expect(() => selectAlphaBetaMove(wonBoard, 2, abConfig)).toThrow(
      AITerminalBoardError
    );
  });
});
