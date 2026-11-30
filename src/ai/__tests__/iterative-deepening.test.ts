import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBoard, dropPiece } from '../../engine/board';
import { BOARD_COLS, BOARD_ROWS } from '../../lib/constants';
import {
  AITerminalBoardError,
  type AIAlgorithm,
} from '../../types/ai';
import { createAIConfig } from '../config';
import { selectAIMove } from '../select-move';
import {
  selectAlphaBetaMove,
  selectIterativeDeepeningMove,
} from '../strategies/minimax';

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

describe('Iterative Deepening (selectIterativeDeepeningMove)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reaches maxDepth when time budget is ample and matches Alpha-Beta score', () => {
    const board = dropPiece(createBoard(), 3, 1)!.board;
    const idConfig = createAIConfig({
      algorithm: 'iterative-deepening',
      maxDepth: 4,
      timeLimitMs: 5000,
    });
    const abConfig = createAIConfig({
      algorithm: 'alpha-beta',
      maxDepth: 4,
    });

    const idResult = selectIterativeDeepeningMove(board, 2, idConfig);
    const abResult = selectAlphaBetaMove(board, 2, abConfig);

    expect(idResult.stats.depthReached).toBe(4);
    expect(idResult.score).toBe(abResult.score);
    // Cumulative nodes across depths 1..4 must be >= single depth-4 search
    expect(idResult.stats.nodesExplored).toBeGreaterThanOrEqual(
      abResult.stats.nodesExplored
    );
    // All 7 legal columns evaluated at the same completed depth 4
    expect(Object.keys(idResult.stats.moveScores)).toHaveLength(7);
    expect(idResult.stats.topMoves).toHaveLength(3);
    expect(idResult.stats.topMoves[0].score).toBe(idResult.score);
  });

  it('preserves the last fully completed iteration when deadline expires mid-search', () => {
    const board = createBoard();
    let callCount = 0;
    // Allow depth 1 & 2 (~17 calls), then jump past 10ms during depth 3/4
    vi.spyOn(performance, 'now').mockImplementation(() => {
      callCount++;
      return callCount <= 25 ? 1 : 25;
    });

    const config = createAIConfig({
      algorithm: 'iterative-deepening',
      maxDepth: 6,
      timeLimitMs: 10,
    });

    const result = selectIterativeDeepeningMove(board, 1, config);

    expect(result.stats.depthReached).toBeGreaterThanOrEqual(1);
    expect(result.stats.depthReached).toBeLessThan(6);
    expect(Object.keys(result.stats.moveScores)).toHaveLength(7);
    expect(result.stats.topMoves).toHaveLength(3);
    expect(result.explanation.toLowerCase()).toContain('stopped early');
  });

  it('returns a deterministic legal fallback move if timeout occurs before depth 1 completes', () => {
    const board = createBoard();
    let callCount = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => {
      callCount++;
      // startTime = 0, next check immediately exceeds timeLimitMs (5ms)
      return callCount === 1 ? 0 : 100;
    });

    const config = createAIConfig({
      algorithm: 'iterative-deepening',
      maxDepth: 4,
      timeLimitMs: 5,
    });

    const result = selectIterativeDeepeningMove(board, 1, config);
    expect(result.stats.depthReached).toBe(0);
    expect(result.column).toBe(3); // Deterministic center-first fallback
    expect(result.explanation.toLowerCase()).toContain('fallback');
  });
});

describe('Unified AI Dispatcher (selectAIMove)', () => {
  const algorithms: AIAlgorithm[] = [
    'random',
    'greedy',
    'minimax',
    'alpha-beta',
    'iterative-deepening',
  ];

  for (const algorithm of algorithms) {
    it(`routes '${algorithm}' and returns a valid AIResult structure`, () => {
      const board = createBoard();
      const config = createAIConfig({
        algorithm,
        maxDepth: 2,
        seed: 7,
        timeLimitMs: 1000,
      });

      const result = selectAIMove(board, 1, config);
      expect(result.column).toBeGreaterThanOrEqual(0);
      expect(result.column).toBeLessThanOrEqual(6);
      expect(typeof result.score).toBe('number');
      expect(typeof result.explanation).toBe('string');
      expect(result.stats.nodesExplored).toBeGreaterThanOrEqual(1);
      expect(result.stats.executionTimeMs).toBeGreaterThanOrEqual(0);
      expect(result.stats.topMoves.length).toBeGreaterThanOrEqual(1);
      expect(result.stats.topMoves.length).toBeLessThanOrEqual(3);
    });

    it(`throws AITerminalBoardError for '${algorithm}' on full or won boards`, () => {
      const config = createAIConfig({ algorithm, maxDepth: 2, seed: 7 });
      expect(() => selectAIMove(createFullDrawBoard(), 1, config)).toThrow(
        AITerminalBoardError
      );

      const wonBoard = createBoard();
      wonBoard[5][0] = 1;
      wonBoard[5][1] = 1;
      wonBoard[5][2] = 1;
      wonBoard[5][3] = 1;
      expect(() => selectAIMove(wonBoard, 2, config)).toThrow(AITerminalBoardError);
    });
  }
});
