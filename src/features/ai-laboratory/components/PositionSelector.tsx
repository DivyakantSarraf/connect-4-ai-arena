import { useState, type ChangeEvent, type FormEvent } from 'react';
import { AlertTriangle, RotateCcw, Trash2, Undo2 } from 'lucide-react';
import { BENCHMARK_POSITIONS } from '../../../ai/benchmark';
import { GameBoard } from '../../../components/game/GameBoard';
import { Button } from '../../../components/ui/Button';
import { cn } from '../../../lib/utils';
import type { Board, GameStatus, Player, WinResult } from '../../../types/game';

export interface PositionSelectorProps {
  positionId: string;
  positionName: string;
  moves: number[];
  board: Board;
  sideToMove: Player;
  winner: WinResult | null;
  isTerminal: boolean;
  positionError: string | null;
  disabled?: boolean;
  onSelectPreset: (presetId: string) => void;
  onDropColumn: (col: number) => void;
  onUndo: () => void;
  onClear: () => void;
  onApplySequence: (rawInput: string) => boolean;
}

/**
 * Board-position setup interface for the AI Laboratory.
 * Supports benchmark presets (B01–B06), interactive GameBoard construction,
 * undo/clear controls, and 1-based (1–7) move-sequence input with validation.
 */
export function PositionSelector({
  positionId,
  positionName,
  moves,
  board,
  sideToMove,
  winner,
  isTerminal,
  positionError,
  disabled = false,
  onSelectPreset,
  onDropColumn,
  onUndo,
  onClear,
  onApplySequence,
}: PositionSelectorProps) {
  const [sequenceInput, setSequenceInput] = useState(() =>
    moves.map((m) => m + 1).join(' ')
  );

  const boardStatus: GameStatus = winner ? 'won' : isTerminal ? 'draw' : 'playing';

  const handlePresetChange = (e: ChangeEvent<HTMLSelectElement>) => {
    const nextId = e.target.value;
    const preset = BENCHMARK_POSITIONS.find((p) => p.id === nextId);
    if (!preset) return;
    onSelectPreset(nextId);
    setSequenceInput(preset.moves.map((m) => m + 1).join(' '));
  };

  const handleBoardDrop = (col: number) => {
    if (disabled || isTerminal || board[0][col] !== 0) return;
    onDropColumn(col);
    setSequenceInput([...moves, col].map((m) => m + 1).join(' '));
  };

  const handleUndo = () => {
    if (disabled || moves.length === 0) return;
    onUndo();
    setSequenceInput(moves.slice(0, -1).map((m) => m + 1).join(' '));
  };

  const handleClear = () => {
    if (disabled || moves.length === 0) return;
    onClear();
    setSequenceInput('');
  };

  const handleSequenceSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (disabled) return;
    onApplySequence(sequenceInput);
  };

  return (
    <section
      aria-labelledby="lab-position-heading"
      className="rounded-2xl border border-border bg-bg-surface p-4 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2
            id="lab-position-heading"
            className="text-sm font-semibold uppercase tracking-wide font-mono text-text-primary"
          >
            Board Position Setup
          </h2>
          <p className="text-xs text-text-muted">
            Active: <span className="text-text-secondary font-medium">{positionName}</span> ({moves.length} / 42 moves)
          </p>
        </div>

        {/* Side to Move indicator */}
        <div className="inline-flex items-center gap-2 rounded-full border border-border bg-bg-primary px-3 py-1 text-xs">
          <span
            className={cn(
              'h-2.5 w-2.5 rounded-full shrink-0',
              sideToMove === 1 ? 'bg-player1' : 'bg-player2'
            )}
            aria-hidden="true"
          />
          <span className="font-medium text-text-primary">
            {isTerminal
              ? winner
                ? `Terminal: Player ${winner.winner} Won`
                : 'Terminal: Board Full (Draw)'
              : `Player ${sideToMove} (${sideToMove === 1 ? 'Red' : 'Yellow'}) to move`}
          </span>
        </div>
      </div>

      {/* Preset Selector */}
      <div className="space-y-1.5">
        <label
          htmlFor="lab-preset-select"
          className="block text-xs font-mono uppercase tracking-wider text-text-secondary"
        >
          Benchmark Preset
        </label>
        <select
          id="lab-preset-select"
          value={positionId}
          onChange={handlePresetChange}
          disabled={disabled}
          className={cn(
            'w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-sm text-text-primary',
            'focus:outline-none focus:ring-2 focus:ring-accent disabled:opacity-50'
          )}
        >
          {BENCHMARK_POSITIONS.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.id} — {preset.name} ({preset.moves.length} moves)
            </option>
          ))}
          {positionId === 'custom' && (
            <option value="custom" disabled>
              Custom Position ({moves.length} moves)
            </option>
          )}
        </select>
      </div>

      {/* Interactive Board */}
      <div className="pt-1">
        <GameBoard
          board={board}
          currentPlayer={sideToMove}
          status={boardStatus}
          winner={winner}
          lastMove={null}
          disabled={disabled || isTerminal}
          onSelectColumn={handleBoardDrop}
        />
      </div>

      {/* Undo / Clear Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleUndo}
            disabled={disabled || moves.length === 0}
          >
            <Undo2 className="h-4 w-4" aria-hidden="true" />
            Undo Last Move
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleClear}
            disabled={disabled || moves.length === 0}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Clear Board
          </Button>
        </div>
      </div>

      {/* Manual 1-based Move Sequence Input */}
      <form onSubmit={handleSequenceSubmit} className="space-y-1.5 pt-2 border-t border-border">
        <label
          htmlFor="lab-move-sequence"
          className="block text-xs font-mono uppercase tracking-wider text-text-secondary"
        >
          Move Sequence (Columns 1–7)
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            id="lab-move-sequence"
            type="text"
            value={sequenceInput}
            onChange={(e) => setSequenceInput(e.target.value)}
            disabled={disabled}
            placeholder="e.g. 4 4 3 5 (columns 1–7)"
            className={cn(
              'flex-1 rounded-lg border border-border bg-bg-primary px-3 py-2 text-sm font-mono text-text-primary',
              'focus:outline-none focus:ring-2 focus:ring-accent disabled:opacity-50',
              'placeholder:text-text-muted'
            )}
          />
          <Button type="submit" variant="secondary" size="sm" disabled={disabled}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Apply Sequence
          </Button>
        </div>
        <p className="text-[11px] text-text-muted">
          Enter 1-based column numbers (1–7) separated by spaces or commas. Stored internally as 0-based indices.
        </p>
      </form>

      {/* Validation Error Alert */}
      {positionError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-error/40 bg-error/10 px-3 py-2 text-xs text-error"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{positionError}</span>
        </div>
      )}

      {/* Terminal Board Warning */}
      {isTerminal && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            This position is terminal ({winner ? `Player ${winner.winner} won` : 'draw'}). Undo a move or select another position to run benchmarks.
          </span>
        </div>
      )}
    </section>
  );
}
