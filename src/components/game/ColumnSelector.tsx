import { ChevronDown } from 'lucide-react';
import type { Player } from '../../types/game';
import { Piece } from './Piece';
import { cn } from '../../lib/utils';

interface ColumnSelectorProps {
  col: number;
  currentPlayer: Player;
  disabled: boolean;
  isActive: boolean;
  isHint?: boolean;
  onSelect: (col: number) => void;
  onHover: (col: number | null) => void;
}

/** Interactive column header button showing a preview piece on hover or keyboard focus. */
export function ColumnSelector({
  col,
  currentPlayer,
  disabled,
  isActive,
  isHint = false,
  onSelect,
  onHover,
}: ColumnSelectorProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={`Drop piece in column ${col + 1}${isHint ? ' (AI Hint)' : ''}`}
      onClick={() => onSelect(col)}
      onMouseEnter={() => onHover(col)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(col)}
      onBlur={() => onHover(null)}
      className={cn(
        'group relative flex h-11 sm:h-12 w-full items-center justify-center rounded-lg transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
        isHint && !disabled && 'ring-2 ring-success bg-success/15',
        disabled
          ? 'cursor-not-allowed opacity-30'
          : 'cursor-pointer hover:bg-bg-surface/80'
      )}
    >
      {isActive && !disabled ? (
        <div className="h-7 w-7 sm:h-9 sm:w-9 pointer-events-none">
          <Piece value={currentPlayer} isPreview />
        </div>
      ) : (
        <ChevronDown
          className={cn(
            'h-4 w-4 transition-opacity pointer-events-none',
            isHint && !disabled
              ? 'text-success opacity-100'
              : 'text-text-muted opacity-50 group-hover:opacity-100'
          )}
          aria-hidden="true"
        />
      )}
    </button>
  );
}
