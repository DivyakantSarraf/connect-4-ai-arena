import { Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { cn } from '../../../lib/utils';
import type { Player } from '../../../types/game';
import type { BattleSpeed, BattleStatus, HeldMove } from '../hooks/useAIBattle';

export interface BattleControlsProps {
  status: BattleStatus;
  speed: BattleSpeed;
  isThinking: boolean;
  heldResult: HeldMove | null;
  startingPlayer?: Player;
  canChangeStartingPlayer?: boolean;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onStep: () => void;
  onReset: () => void;
  onSpeedChange: (speed: BattleSpeed) => void;
  onStartingPlayerChange?: (player: Player) => void;
}

const SPEED_OPTIONS: Array<{ id: BattleSpeed; label: string; desc: string }> = [
  { id: 'slow', label: 'Slow', desc: '1.2s delay' },
  { id: 'normal', label: 'Normal', desc: '0.6s delay' },
  { id: 'fast', label: 'Fast', desc: '250ms delay' },
  { id: 'instant', label: 'Instant', desc: '0s delay' },
];

export function BattleControls({
  status,
  speed,
  isThinking,
  heldResult,
  startingPlayer = 1,
  canChangeStartingPlayer = true,
  onStart,
  onPause,
  onResume,
  onStep,
  onReset,
  onSpeedChange,
  onStartingPlayerChange,
}: BattleControlsProps) {
  const isRunning = status === 'running';
  const isPaused = status === 'paused';
  const isIdle = status === 'idle';
  const isCompleted = status === 'completed';

  return (
    <div className="rounded-xl border border-border bg-bg-surface p-4 space-y-4">
      {/* Top bar: Status indicator & Main action buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Match status badge */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono uppercase tracking-wider text-text-secondary">
            Match Status:
          </span>
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium',
              isRunning && 'bg-success/15 text-success border border-success/30',
              isPaused && 'bg-warning/15 text-warning border border-warning/30',
              isCompleted && 'bg-accent/15 text-accent border border-accent/30',
              isIdle && 'bg-bg-primary text-text-muted border border-border'
            )}
          >
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                isRunning && 'bg-success animate-pulse',
                isPaused && 'bg-warning',
                isCompleted && 'bg-accent',
                isIdle && 'bg-text-muted'
              )}
              aria-hidden="true"
            />
            {isRunning && (isThinking ? 'AI Thinking…' : 'Running')}
            {isPaused && (heldResult ? 'Paused (Move Ready)' : 'Paused')}
            {isCompleted && 'Match Completed'}
            {isIdle && 'Ready to Start'}
          </span>
        </div>

        {/* Action button cluster */}
        <div className="flex items-center gap-2">
          {/* Start or Resume */}
          {isIdle && (
            <Button variant="primary" size="sm" onClick={onStart}>
              <Play className="h-4 w-4" aria-hidden="true" />
              Start Battle
            </Button>
          )}

          {isRunning && (
            <Button variant="secondary" size="sm" onClick={onPause}>
              <Pause className="h-4 w-4" aria-hidden="true" />
              Pause
            </Button>
          )}

          {isPaused && (
            <Button variant="primary" size="sm" onClick={onResume}>
              <Play className="h-4 w-4" aria-hidden="true" />
              Resume
            </Button>
          )}

          {isCompleted && (
            <Button variant="primary" size="sm" onClick={onStart}>
              <Play className="h-4 w-4" aria-hidden="true" />
              New Battle
            </Button>
          )}

          {/* Step button */}
          <Button
            variant="secondary"
            size="sm"
            onClick={onStep}
            disabled={isRunning || isCompleted}
            title={
              heldResult
                ? `Apply held move (Column ${heldResult.col + 1})`
                : 'Execute exactly one AI move and remain paused'
            }
          >
            <SkipForward className="h-4 w-4" aria-hidden="true" />
            Step
          </Button>

          {/* Reset button */}
          <Button variant="ghost" size="sm" onClick={onReset} disabled={isIdle}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reset
          </Button>
        </div>
      </div>

      {/* Held result banner if pause occurred mid-search */}
      {heldResult && (
        <div
          role="status"
          className="flex items-center justify-between rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning"
        >
          <div className="flex items-center gap-2">
            <span className="font-semibold">Move Computed:</span>
            <span>
              Player {heldResult.player} selected Column {heldResult.col + 1} (Score:{' '}
              {heldResult.result.score}).
            </span>
          </div>
          <span className="text-[11px] opacity-80">
            Click <strong>Resume</strong> to continue match or <strong>Step</strong> to apply single
            move.
          </span>
        </div>
      )}

      {/* Starting Player Selection */}
      {onStartingPlayerChange && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border">
          <span className="text-xs font-mono uppercase tracking-wider text-text-secondary">
            Starting Turn
          </span>
          <div
            role="radiogroup"
            aria-label="Starting Player"
            className="inline-flex rounded-lg bg-bg-primary p-1 border border-border"
          >
            <button
              type="button"
              role="radio"
              aria-checked={startingPlayer === 1}
              onClick={() => onStartingPlayerChange(1)}
              disabled={!canChangeStartingPlayer}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer min-h-[30px] flex items-center gap-1.5',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 disabled:cursor-not-allowed',
                startingPlayer === 1
                  ? 'bg-player1 text-white shadow-sm'
                  : 'text-text-secondary hover:text-text-primary'
              )}
            >
              <span className="h-2 w-2 rounded-full bg-white/80" aria-hidden="true" />
              Player 1 (Red) Starts
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={startingPlayer === 2}
              onClick={() => onStartingPlayerChange(2)}
              disabled={!canChangeStartingPlayer}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer min-h-[30px] flex items-center gap-1.5',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 disabled:cursor-not-allowed',
                startingPlayer === 2
                  ? 'bg-player2 text-black shadow-sm font-semibold'
                  : 'text-text-secondary hover:text-text-primary'
              )}
            >
              <span className="h-2 w-2 rounded-full bg-black/60" aria-hidden="true" />
              Player 2 (Yellow) Starts
            </button>
          </div>
        </div>
      )}

      {/* Speed Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border">
        <span className="text-xs font-mono uppercase tracking-wider text-text-secondary">
          Simulation Speed
        </span>
        <div
          role="radiogroup"
          aria-label="Simulation Speed"
          className="inline-flex rounded-lg bg-bg-primary p-1 border border-border"
        >
          {SPEED_OPTIONS.map((opt) => {
            const isSelected = speed === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => onSpeedChange(opt.id)}
                title={opt.desc}
                className={cn(
                  'rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer min-h-[30px]',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  isSelected
                    ? 'bg-accent text-white shadow-sm'
                    : 'text-text-secondary hover:text-text-primary'
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
