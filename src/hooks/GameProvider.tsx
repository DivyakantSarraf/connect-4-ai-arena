import { useCallback, useReducer, type ReactNode } from 'react';
import { createGame, makeMove } from '../engine/game';
import { BOARD_COLS } from '../lib/constants';
import type { CellCoord, GameState, Player } from '../types/game';
import { GameContext } from './gameContext';

interface InternalGameState {
  game: GameState;
  lastMove: CellCoord | null;
  startingPlayer: Player;
}

type GameAction =
  | { type: 'DROP_PIECE'; col: number }
  | { type: 'RESTART'; startingPlayer?: Player }
  | { type: 'REMATCH' };

function createInitialState(startingPlayer: Player = 1): InternalGameState {
  const base = createGame();
  return {
    game: {
      ...base,
      currentPlayer: startingPlayer,
    },
    lastMove: null,
    startingPlayer,
  };
}

function gameReducer(state: InternalGameState, action: GameAction): InternalGameState {
  switch (action.type) {
    case 'DROP_PIECE': {
      const result = makeMove(state.game, action.col);
      if (!result) return state;
      return {
        ...state,
        game: result.state,
        lastMove: { row: result.row, col: result.column },
      };
    }
    case 'RESTART':
      return createInitialState(action.startingPlayer ?? state.startingPlayer);
    case 'REMATCH': {
      const nextStarter: Player = state.startingPlayer === 1 ? 2 : 1;
      return createInitialState(nextStarter);
    }
  }
}

/** Provides shared game state and actions to a game mode subtree. */
export function GameProvider({ children }: { children: ReactNode }) {
  const [internal, dispatch] = useReducer(gameReducer, 1, createInitialState);

  const dropInColumn = useCallback(
    (col: number): boolean => {
      const valid =
        internal.game.status === 'playing' &&
        col >= 0 &&
        col < BOARD_COLS &&
        internal.game.board[0][col] === 0;
      if (!valid) return false;
      dispatch({ type: 'DROP_PIECE', col });
      return true;
    },
    [internal.game.board, internal.game.status]
  );

  const restartGame = useCallback((newStartingPlayer?: Player) => {
    const starter =
      newStartingPlayer === 1 || newStartingPlayer === 2 ? newStartingPlayer : undefined;
    dispatch({ type: 'RESTART', startingPlayer: starter });
  }, []);

  const rematchGame = useCallback(() => {
    dispatch({ type: 'REMATCH' });
  }, []);

  return (
    <GameContext.Provider
      value={{
        state: internal.game,
        lastMove: internal.lastMove,
        startingPlayer: internal.startingPlayer,
        dropInColumn,
        restartGame,
        rematchGame,
      }}
    >
      {children}
    </GameContext.Provider>
  );
}
