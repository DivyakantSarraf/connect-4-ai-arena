import { createContext } from 'react';
import type { CellCoord, GameState, Player } from '../types/game';

export interface GameContextValue {
  state: GameState;
  lastMove: CellCoord | null;
  startingPlayer: Player;
  dropInColumn: (col: number) => boolean;
  restartGame: (newStartingPlayer?: Player) => void;
  rematchGame: () => void;
}

export const GameContext = createContext<GameContextValue | null>(null);
