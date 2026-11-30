import type { CSSProperties } from 'react';
import type { CellState } from '../../types/game';
import { cn } from '../../lib/utils';

interface PieceProps {
  value: CellState;
  isWinning?: boolean;
  isNew?: boolean;
  dropRows?: number;
  isPreview?: boolean;
}

/**
 * Renders a Connect Four disc (Red for Player 1, Yellow for Player 2, or empty slot).
 * Includes distinct inner geometric markings so players are distinguishable without relying solely on colour.
 */
export function Piece({
  value,
  isWinning = false,
  isNew = false,
  dropRows = 6,
  isPreview = false,
}: PieceProps) {
  if (value === 0) {
    return (
      <div
        className="h-full w-full rounded-full bg-board-cell shadow-inner border border-black/25"
        aria-hidden="true"
      />
    );
  }

  const isRed = value === 1;
  const style = isNew
    ? ({ '--drop-rows': dropRows } as CSSProperties)
    : undefined;

  return (
    <div
      style={style}
      aria-hidden="true"
      className={cn(
        'relative h-full w-full rounded-full flex items-center justify-center transition-transform duration-150',
        isRed
          ? 'bg-piece-red shadow-[inset_0_-3px_0_rgba(0,0,0,0.28),0_2px_6px_rgba(0,0,0,0.35)]'
          : 'bg-piece-yellow shadow-[inset_0_-3px_0_rgba(0,0,0,0.22),0_2px_6px_rgba(0,0,0,0.35)]',
        isNew && 'animate-piece-drop',
        isPreview && 'opacity-45 scale-95',
        isWinning && 'ring-4 ring-white shadow-[0_0_16px_rgba(255,255,255,0.75)] scale-105 z-10'
      )}
    >
      {/* Colour-blind accessible inner motif: solid ring for P1 (Red), inner dot for P2 (Yellow) */}
      {isRed ? (
        <span className="h-[46%] w-[46%] rounded-full border-2 border-white/35" />
      ) : (
        <span className="h-[26%] w-[26%] rounded-full bg-black/25 ring-2 ring-white/35" />
      )}
    </div>
  );
}
