import { DIFFICULTY_PRESETS, type DifficultyLevel } from '../../../ai/difficulty';
import { cn } from '../../../lib/utils';

interface DifficultySelectorProps {
  value: DifficultyLevel;
  onChange: (level: DifficultyLevel) => void;
}

const LEVELS: DifficultyLevel[] = ['easy', 'medium', 'hard'];

/** Segmented difficulty selector for Easy, Medium, and Hard AI configurations. */
export function DifficultySelector({ value, onChange }: DifficultySelectorProps) {
  const activePreset = DIFFICULTY_PRESETS[value];

  return (
    <div className="rounded-xl border border-border bg-bg-surface p-3.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-mono uppercase tracking-wider text-text-secondary">
          AI Difficulty
        </span>
        <div
          role="radiogroup"
          aria-label="AI Difficulty"
          className="inline-flex rounded-lg bg-bg-primary p-1 border border-border"
        >
          {LEVELS.map((level) => {
            const preset = DIFFICULTY_PRESETS[level];
            const selected = value === level;
            return (
              <button
                key={level}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onChange(level)}
                className={cn(
                  'rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer min-h-[34px]',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  selected
                    ? 'bg-accent text-white shadow-sm'
                    : 'text-text-secondary hover:text-text-primary'
                )}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      <p className="text-xs text-text-muted">{activePreset.summary}</p>
    </div>
  );
}
