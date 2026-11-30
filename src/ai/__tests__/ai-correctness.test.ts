import { describe, expect, it } from 'vitest';
import { createBoard, dropPiece } from '../../engine/board';
import type { Board, Player } from '../../types/game';
import { createAIConfig } from '../config';
import { selectAlphaBetaMove, selectMinimaxMove } from '../strategies/minimax';

function boardFromMoves(moves: number[]): { board: Board; nextPlayer: Player } {
  let board = createBoard();
  let player: Player = 1;
  for (const col of moves) {
    const drop = dropPiece(board, col, player);
    if (!drop) throw new Error(`Illegal test move in col ${col}`);
    board = drop.board;
    player = player === 1 ? 2 : 1;
  }
  return { board, nextPlayer: player };
}

describe('Fair Minimax vs Alpha-Beta Correctness & Efficiency', () => {
  const positions: Array<{ name: string; moves: number[]; depth: number }> = [
    { name: 'empty board depth 2', moves: [], depth: 2 },
    { name: 'empty board depth 4', moves: [], depth: 4 },
    { name: 'opening center exchange depth 4', moves: [3, 3, 2, 4], depth: 4 },
    { name: 'asymmetric mid-game A depth 4', moves: [3, 4, 3, 2, 5, 1, 4, 3], depth: 4 },
    { name: 'asymmetric mid-game B depth 4', moves: [2, 3, 2, 3, 4, 5, 1, 0], depth: 4 },
    { name: 'tactical threat position depth 4', moves: [3, 0, 2, 0, 4, 6], depth: 4 },
    { name: 'stacked center column depth 4', moves: [3, 3, 3, 3, 3, 3, 2, 4], depth: 4 },
  ];

  for (const pos of positions) {
    for (const moveOrdering of [false, true]) {
      it(`matches optimal score and explores <= nodes (${pos.name}, moveOrdering=${moveOrdering})`, () => {
        const { board, nextPlayer } = boardFromMoves(pos.moves);
        const mmConfig = createAIConfig({
          algorithm: 'minimax',
          maxDepth: pos.depth,
          moveOrdering,
        });
        const abConfig = createAIConfig({
          algorithm: 'alpha-beta',
          maxDepth: pos.depth,
          moveOrdering,
        });

        const mm = selectMinimaxMove(board, nextPlayer, mmConfig);
        const ab = selectAlphaBetaMove(board, nextPlayer, abConfig);

        // 1. Optimal evaluation scores must be identical
        expect(ab.score).toBe(mm.score);

        // 2. Both selected columns must achieve the optimal score
        // (Do not require identical columns when multiple columns tie)
        expect(mm.stats.moveScores[mm.column]).toBe(mm.score);
        expect(ab.stats.moveScores[ab.column]).toBe(ab.score);

        // 3. Alpha-Beta must explore no more nodes than plain Minimax
        expect(ab.stats.nodesExplored).toBeLessThanOrEqual(mm.stats.nodesExplored);
      });
    }
  }
});
