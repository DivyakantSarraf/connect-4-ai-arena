import { RotateCcw, Trophy, Scale } from 'lucide-react';
import type { GameStatus, Player } from '../../types/game';
import { Button } from '../ui/Button';

interface WinOverlayProps {
  status: GameStatus;
  winner: Player | null;
  moveCount: number;
  player1Label?: string;
  player2Label?: string;
  rematchLabel?: string;
  onRematch: () => void;
}

/** Banner displayed beneath/beside the board when a game concludes in a win or draw. */
export function WinOverlay({
  status,
  winner,
  moveCount,
  player1Label = 'Player 1',
  player2Label = 'Player 2',
  rematchLabel = 'Rematch (Swap First)',
  onRematch,
}: WinOverlayProps) {
  if (status === 'playing') return null;

  const isWin = status === 'won' && winner !== null;
  const winnerName = winner === 1 ? player1Label : player2Label;

  return (
    <div
      role="status"
      className="flex flex-col sm:flex-row items-center justify-between gap-4 rounded-xl border border-success/40 bg-bg-surface p-4 shadow-lg"
    >
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-success/15 text-success">
          {isWin ? (
            <Trophy className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Scale className="h-5 w-5" aria-hidden="true" />
          )}
        </div>
        <div>
          <h2 className="font-display text-base font-bold text-text-primary">
            {isWin ? `${winnerName} Wins!` : 'It’s a Draw!'}
          </h2>
          <p className="text-xs text-text-secondary">
            {isWin
              ? `Connected four in ${moveCount} moves.`
              : `All 42 cells filled in ${moveCount} moves.`}
          </p>
        </div>
      </div>

      <Button variant="primary" size="md" onClick={onRematch} className="w-full sm:w-auto">
        <RotateCcw className="h-4 w-4" aria-hidden="true" />
        {rematchLabel}
      </Button>
    </div>
  );
}
