import { useEffect, useState } from 'react';
import { BOARD_COLS, BOARD_ROWS } from '../../lib/constants';
import type { Board, CellCoord, GameStatus, Player, WinResult } from '../../types/game';
import { Cell } from './Cell';
import { ColumnSelector } from './ColumnSelector';

interface GameBoardProps {
  board: Board;
  currentPlayer: Player;
  status: GameStatus;
  winner: WinResult | null;
  lastMove: CellCoord | null;
  disabled?: boolean;
  hintColumn?: number | null;
  onSelectColumn: (col: number) => void;
  onRequestHint?: () => void;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function isInteractiveControl(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.closest('button, a, [role="button"]') !== null;
}

/**
 * Interactive 6x7 Connect Four board with column hover previews,
 * full-column touch/click targets, winning cell highlights, and keyboard navigation.
 */
export function GameBoard({
  board,
  currentPlayer,
  status,
  winner,
  lastMove,
  disabled = false,
  hintColumn = null,
  onSelectColumn,
  onRequestHint,
}: GameBoardProps) {
  const [activeCol, setActiveCol] = useState<number | null>(null);
  const isPlaying = status === 'playing' && !disabled;

  const isWinningCell = (row: number, col: number): boolean => {
    if (!winner) return false;
    return winner.cells.some((c) => c.row === row && c.col === col);
  };

  useEffect(() => {
    if (!isPlaying) return;

    const handleWindowKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isEditableElement(e.target)) {
        return;
      }

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setActiveCol((prev) => (prev === null ? 3 : (prev + BOARD_COLS - 1) % BOARD_COLS));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setActiveCol((prev) => (prev === null ? 3 : (prev + 1) % BOARD_COLS));
      } else if (e.key === ' ' && onRequestHint) {
        if (isInteractiveControl(e.target)) {
          return;
        }
        e.preventDefault();
        onRequestHint();
      } else if (e.key === 'Enter' || e.key === ' ') {
        // Let focused buttons/links (e.g., Restart, Exit, ColumnSelector) handle their own activation
        if (isInteractiveControl(e.target) || activeCol === null) {
          return;
        }
        e.preventDefault();
        if (board[0][activeCol] === 0) {
          onSelectColumn(activeCol);
        }
      } else if (e.key >= '1' && e.key <= '7') {
        const col = Number(e.key) - 1;
        setActiveCol(col);
        if (board[0][col] === 0) {
          onSelectColumn(col);
        }
      }
    };

    window.addEventListener('keydown', handleWindowKeyDown);
    return () => window.removeEventListener('keydown', handleWindowKeyDown);
  }, [activeCol, board, isPlaying, onRequestHint, onSelectColumn]);

  const isColumnFull = (col: number): boolean => board[0][col] !== 0;

  return (
    <div className="w-full max-w-[540px] mx-auto select-none">
      {/* Column selector row (hover preview + keyboard buttons) */}
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5 px-2 sm:px-3 mb-1.5">
        {Array.from({ length: BOARD_COLS }, (_, col) => (
          <ColumnSelector
            key={col}
            col={col}
            currentPlayer={currentPlayer}
            disabled={!isPlaying || isColumnFull(col)}
            isActive={activeCol === col}
            isHint={hintColumn === col}
            onSelect={onSelectColumn}
            onHover={setActiveCol}
          />
        ))}
      </div>

      {/* Main 6x7 Board Frame */}
      <div
        role="grid"
        aria-label="Connect Four board"
        className="relative rounded-2xl bg-board-frame p-2 sm:p-3 shadow-[0_12px_36px_rgba(0,0,0,0.45)] border border-blue-500/40"
      >
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {Array.from({ length: BOARD_ROWS }, (_, row) =>
            Array.from({ length: BOARD_COLS }, (__, col) => {
              const isLast =
                lastMove !== null && lastMove.row === row && lastMove.col === col;
              return (
                <div
                  key={`${row}-${col}`}
                  role="presentation"
                  onClick={() => {
                    if (isPlaying && !isColumnFull(col)) {
                      onSelectColumn(col);
                    }
                  }}
                  onMouseEnter={() => {
                    if (isPlaying && !isColumnFull(col)) {
                      setActiveCol(col);
                    }
                  }}
                  onMouseLeave={() => setActiveCol(null)}
                  className={
                    isPlaying && !isColumnFull(col)
                      ? 'cursor-pointer'
                      : 'cursor-default'
                  }
                >
                  <Cell
                    row={row}
                    col={col}
                    value={board[row][col]}
                    isWinning={isWinningCell(row, col)}
                    isLastMove={isLast}
                    isColumnHighlighted={
                      isPlaying && activeCol === col && !isColumnFull(col)
                    }
                  />
                </div>
              );
            })
          )}
        </div>
      </div>

      <p className="mt-2.5 text-center text-xs text-text-muted">
        Click any column or use <kbd className="font-mono px-1 py-0.5 rounded bg-bg-surface border border-border">←</kbd>{' '}
        <kbd className="font-mono px-1 py-0.5 rounded bg-bg-surface border border-border">→</kbd> +{' '}
        <kbd className="font-mono px-1 py-0.5 rounded bg-bg-surface border border-border">Enter</kbd> (or keys 1–7)
        {onRequestHint && (
          <>
            {' '}• Press <kbd className="font-mono px-1 py-0.5 rounded bg-bg-surface border border-border">Space</kbd> for AI Hint
          </>
        )}
      </p>
    </div>
  );
}
