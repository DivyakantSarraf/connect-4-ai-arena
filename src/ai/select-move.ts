import type { AIConfig, AIResult } from '../types/ai';
import type { Board, Player } from '../types/game';
import { selectGreedyMove } from './strategies/greedy';
import {
  selectAlphaBetaMove,
  selectIterativeDeepeningMove,
  selectMinimaxMove,
} from './strategies/minimax';
import { selectRandomMove } from './strategies/random';

/**
 * Unified synchronous AI move dispatcher routing every supported `AIAlgorithm`
 * to its strategy implementation and returning a consistent `AIResult`.
 */
export function selectAIMove(
  board: Board,
  player: Player,
  config: AIConfig
): AIResult {
  switch (config.algorithm) {
    case 'random':
      return selectRandomMove(board, player, config);
    case 'greedy':
      return selectGreedyMove(board, player, config);
    case 'minimax':
      return selectMinimaxMove(board, player, config);
    case 'alpha-beta':
      return selectAlphaBetaMove(board, player, config);
    case 'iterative-deepening':
      return selectIterativeDeepeningMove(board, player, config);
  }
}
