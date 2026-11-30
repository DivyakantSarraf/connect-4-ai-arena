import type { GameStatus as Status, Player } from '../../types/game';
import { Piece } from './Piece';
import { cn } from '../../lib/utils';

interface TurnIndicatorProps {
  currentPlayer: Player;
  status: Status;
  winner: Player | null;
  player1Label?: string;
  player2Label?: string;
  aiThinking?: boolean;
}

/** Displays both players' identities, colours, and which player is currently active. */
export function TurnIndicator({
  currentPlayer,
  status,
  winner,
  player1Label = 'Player 1',
  player2Label = 'Player 2',
  aiThinking = false,
}: TurnIndicatorProps) {
  const players: Array<{ id: Player; label: string; colorName: string }> = [
    { id: 1, label: player1Label, colorName: 'Red' },
    { id: 2, label: player2Label, colorName: 'Yellow' },
  ];

  return (
    <div className="grid grid-cols-2 gap-3">
      {players.map((p) => {
        const isTurn = status === 'playing' && currentPlayer === p.id;
        const isWinner = status === 'won' && winner === p.id;

        return (
          <div
            key={p.id}
            className={cn(
              'flex items-center gap-3 rounded-xl border px-3.5 py-2.5 transition-all duration-150',
              isWinner
                ? 'border-success bg-success/10 shadow-sm'
                : isTurn
                  ? 'border-accent bg-bg-surface shadow-sm'
                  : 'border-border bg-bg-surface/50 opacity-70'
            )}
          >
            <div className="h-7 w-7 shrink-0">
              <Piece value={p.id} isWinning={isWinner} />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-text-primary truncate">
                {p.label}
              </div>
              <div className="text-xs text-text-secondary">
                {isWinner
                  ? 'Winner!'
                  : isTurn && p.id === 2 && aiThinking
                    ? `${p.colorName} • Thinking...`
                    : isTurn
                      ? `${p.colorName} • Active Turn`
                      : p.colorName}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
