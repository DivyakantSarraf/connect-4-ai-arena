import { TOTAL_CELLS } from '../../lib/constants';
import type { GameStatus as Status, Player } from '../../types/game';

interface GameStatusProps {
  status: Status;
  currentPlayer: Player;
  winner: Player | null;
  moveCount: number;
}

/** Announces the current game state and displays the move counter. */
export function GameStatus({
  status,
  currentPlayer,
  winner,
  moveCount,
}: GameStatusProps) {
  let statusText = `Player ${currentPlayer}'s turn (${currentPlayer === 1 ? 'Red' : 'Yellow'})`;
  if (status === 'won' && winner !== null) {
    statusText = `Player ${winner} (${winner === 1 ? 'Red' : 'Yellow'}) wins!`;
  } else if (status === 'draw') {
    statusText = 'Game ended in a draw!';
  }

  return (
    <div className="flex items-center justify-between rounded-xl border border-border bg-bg-surface px-4 py-2.5">
      <p
        aria-live="polite"
        className="text-sm font-medium text-text-primary"
      >
        {statusText}
      </p>
      <span className="font-mono text-xs text-text-secondary">
        Move {moveCount} / {TOTAL_CELLS}
      </span>
    </div>
  );
}
