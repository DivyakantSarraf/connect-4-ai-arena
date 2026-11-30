import { useContext } from 'react';
import { GameContext, type GameContextValue } from './gameContext';

/** Hook to access the current GameContext; throws if used outside GameProvider. */
export function useGameState(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) {
    throw new Error('useGameState must be used within a GameProvider');
  }
  return ctx;
}
