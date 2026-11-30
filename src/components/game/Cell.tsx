import type { CellState } from '../../types/game';
import { Piece } from './Piece';
import { cn } from '../../lib/utils';

interface CellProps {
  row: number;
  col: number;
  value: CellState;
  isWinning: boolean;
  isLastMove: boolean;
  isColumnHighlighted: boolean;
}

/** Single grid cell on the Connect Four board with ARIA semantics. */
export function Cell({
  row,
  col,
  value,
  isWinning,
  isLastMove,
  isColumnHighlighted,
}: CellProps) {
  const occupantLabel =
    value === 1 ? 'Player 1 (Red)' : value === 2 ? 'Player 2 (Yellow)' : 'Empty';

  return (
    <div
      role="gridcell"
      aria-label={`Row ${row + 1}, Column ${col + 1}: ${occupantLabel}${isWinning ? ' (Winning piece)' : ''}`}
      className={cn(
        'aspect-square p-1 sm:p-1.5 rounded-lg transition-colors duration-150',
        isColumnHighlighted && 'bg-white/10'
      )}
    >
      <Piece
        value={value}
        isWinning={isWinning}
        isNew={isLastMove}
        dropRows={row + 1}
      />
    </div>
  );
}
