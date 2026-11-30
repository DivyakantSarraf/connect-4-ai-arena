import type { ChangeEvent } from 'react';
import { PERSONALITY_PRESETS, validateAIConfig } from '../../ai/config';
import { cn } from '../../lib/utils';
import type { AIAlgorithm, AIConfig, AIPersonality } from '../../types/ai';

export interface AIConfigFormProps {
  value: AIConfig;
  onChange: (config: AIConfig) => void;
  disabled?: boolean;
  idPrefix?: string;
  allowedAlgorithms?: AIAlgorithm[];
  compact?: boolean;
}

const ALL_ALGORITHMS: Array<{
  id: AIAlgorithm;
  label: string;
  description: string;
}> = [
  {
    id: 'random',
    label: 'Random',
    description: 'Uniform random moves across legal columns (baseline).',
  },
  {
    id: 'greedy',
    label: 'Greedy (1-Ply)',
    description: 'Evaluates immediate board state without deep lookahead.',
  },
  {
    id: 'minimax',
    label: 'Minimax',
    description: 'Exhaustive game-tree search (bounded to depth ≤ 5).',
  },
  {
    id: 'alpha-beta',
    label: 'Alpha-Beta',
    description: 'Minimax with alpha-beta branch pruning and move ordering.',
  },
  {
    id: 'iterative-deepening',
    label: 'Iterative Deepening',
    description: 'Time-bounded progressive search from depth 1 upwards.',
  },
];

const PERSONALITY_OPTIONS: Array<{
  id: Exclude<AIPersonality, 'custom'>;
  label: string;
  description: string;
}> = [
  { id: 'balanced', label: 'Balanced', description: 'Equal weight on winning and blocking opponent' },
  { id: 'aggressive', label: 'Aggressive', description: 'Prioritizes open threes and central attack' },
  { id: 'defensive', label: 'Defensive', description: 'Heavily penalizes opponent open lines and threats' },
];

/**
 * Reusable AI configuration form component supporting all 5 AI algorithms,
 * search depths, time bounds, move ordering, transposition table, and personality presets.
 */
export function AIConfigForm({
  value,
  onChange,
  disabled = false,
  idPrefix = 'ai-config',
  allowedAlgorithms,
  compact = false,
}: AIConfigFormProps) {
  const algorithms = allowedAlgorithms
    ? ALL_ALGORITHMS.filter((a) => allowedAlgorithms.includes(a.id))
    : ALL_ALGORITHMS;

  const currentAlgo = algorithms.find((a) => a.id === value.algorithm) ?? algorithms[0];

  // Validation check
  let validationError: string | null = null;
  try {
    validateAIConfig(value);
  } catch (err) {
    if (err instanceof Error) {
      validationError = err.message;
    }
  }

  const handleAlgorithmChange = (e: ChangeEvent<HTMLSelectElement>) => {
    const nextAlgo = e.target.value as AIAlgorithm;
    let nextDepth = value.maxDepth;

    if (nextAlgo === 'minimax') {
      nextDepth = Math.min(Math.max(nextDepth, 1), 5);
    } else if (nextAlgo === 'greedy' || nextAlgo === 'random') {
      nextDepth = 1;
    } else if (nextAlgo === 'alpha-beta' || nextAlgo === 'iterative-deepening') {
      if (nextDepth < 2) nextDepth = 4;
    }

    const nextTimeLimit =
      nextAlgo === 'iterative-deepening' ? value.timeLimitMs ?? 1500 : undefined;

    onChange({
      ...value,
      algorithm: nextAlgo,
      maxDepth: nextDepth,
      timeLimitMs: nextTimeLimit,
      seed: nextAlgo === 'random' ? value.seed : undefined,
      moveOrdering:
        nextAlgo === 'alpha-beta' || nextAlgo === 'iterative-deepening'
          ? value.moveOrdering ?? true
          : false,
      useTranspositionTable:
        nextAlgo === 'alpha-beta' || nextAlgo === 'iterative-deepening'
          ? value.useTranspositionTable ?? false
          : false,
    });
  };

  const handleDepthChange = (e: ChangeEvent<HTMLSelectElement>) => {
    const depth = parseInt(e.target.value, 10);
    if (!Number.isNaN(depth)) {
      onChange({ ...value, maxDepth: depth });
    }
  };

  const handleTimeLimitChange = (e: ChangeEvent<HTMLSelectElement | HTMLInputElement>) => {
    const limit = parseInt(e.target.value, 10);
    if (!Number.isNaN(limit) && limit > 0) {
      onChange({ ...value, timeLimitMs: limit });
    }
  };

  const handlePersonalityChange = (e: ChangeEvent<HTMLSelectElement>) => {
    const personality = e.target.value as Exclude<AIPersonality, 'custom'>;
    const newWeights = PERSONALITY_PRESETS[personality];
    onChange({
      ...value,
      personality,
      weights: { ...newWeights },
    });
  };

  const handleMoveOrderingToggle = (e: ChangeEvent<HTMLInputElement>) => {
    onChange({ ...value, moveOrdering: e.target.checked });
  };

  const handleTranspositionToggle = (e: ChangeEvent<HTMLInputElement>) => {
    onChange({ ...value, useTranspositionTable: e.target.checked });
  };

  const handleBlunderRateChange = (e: ChangeEvent<HTMLInputElement>) => {
    const rate = parseFloat(e.target.value);
    if (!Number.isNaN(rate)) {
      onChange({ ...value, blunderRate: rate });
    }
  };

  const handleSeedChange = (e: ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.trim();
    if (raw === '') {
      onChange({ ...value, seed: undefined });
      return;
    }
    const seed = parseInt(raw, 10);
    if (!Number.isNaN(seed)) {
      onChange({ ...value, seed });
    }
  };

  const showDepth =
    value.algorithm === 'minimax' ||
    value.algorithm === 'alpha-beta' ||
    value.algorithm === 'iterative-deepening';

  const showTimeLimit = value.algorithm === 'iterative-deepening';
  const showMoveOrdering =
    value.algorithm === 'alpha-beta' || value.algorithm === 'iterative-deepening';
  const showTransposition =
    value.algorithm === 'alpha-beta' || value.algorithm === 'iterative-deepening';
  const showBlunderRate = value.algorithm === 'greedy';
  const showSeed = value.algorithm === 'random';
  const showPersonality = value.algorithm !== 'random';

  const depthMax = value.algorithm === 'minimax' ? 5 : 8;
  const depthOptions = Array.from({ length: depthMax }, (_, i) => i + 1);

  return (
    <div
      className={cn(
        'rounded-xl border border-border bg-bg-surface text-text-primary',
        compact ? 'p-3 space-y-3' : 'p-4 space-y-4'
      )}
    >
      {/* Algorithm Selection */}
      <div className="space-y-1.5">
        <label
          htmlFor={`${idPrefix}-algorithm`}
          className="block text-xs font-mono uppercase tracking-wider text-text-secondary"
        >
          Algorithm
        </label>
        <select
          id={`${idPrefix}-algorithm`}
          value={value.algorithm}
          onChange={handleAlgorithmChange}
          disabled={disabled}
          className={cn(
            'w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-sm text-text-primary',
            'focus:outline-none focus:ring-2 focus:ring-accent disabled:opacity-50'
          )}
        >
          {algorithms.map((a) => (
            <option key={a.id} value={a.id}>
              {a.label}
            </option>
          ))}
        </select>
        <p className="text-xs text-text-muted">{currentAlgo.description}</p>
      </div>

      {/* Grid of secondary controls */}
      <div className={cn('grid gap-3', compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2')}>
        {/* Search Depth */}
        {showDepth && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor={`${idPrefix}-depth`}
                className="text-xs font-mono uppercase tracking-wider text-text-secondary"
              >
                {value.algorithm === 'iterative-deepening' ? 'Max Depth Target' : 'Search Depth'}
              </label>
              {value.algorithm === 'minimax' && (
                <span className="text-[10px] text-accent font-medium">Max 5 (Exhaustive)</span>
              )}
            </div>
            <select
              id={`${idPrefix}-depth`}
              value={value.maxDepth}
              onChange={handleDepthChange}
              disabled={disabled}
              className={cn(
                'w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-sm text-text-primary',
                'focus:outline-none focus:ring-2 focus:ring-accent disabled:opacity-50'
              )}
            >
              {depthOptions.map((d) => (
                <option key={d} value={d}>
                  Depth {d} {d === 1 ? '(1 ply)' : `(${d} plies)`}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Time Limit for Iterative Deepening */}
        {showTimeLimit && (
          <div className="space-y-1.5">
            <label
              htmlFor={`${idPrefix}-timelimit`}
              className="text-xs font-mono uppercase tracking-wider text-text-secondary"
            >
              Time Limit (ms)
            </label>
            <select
              id={`${idPrefix}-timelimit`}
              value={value.timeLimitMs ?? 1500}
              onChange={handleTimeLimitChange}
              disabled={disabled}
              className={cn(
                'w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-sm text-text-primary',
                'focus:outline-none focus:ring-2 focus:ring-accent disabled:opacity-50'
              )}
            >
              <option value={300}>300 ms (Fast / Responsive)</option>
              <option value={500}>500 ms (Quick)</option>
              <option value={1000}>1,000 ms (Balanced 1s)</option>
              <option value={1500}>1,500 ms (Default 1.5s)</option>
              <option value={2000}>2,000 ms (Deep 2s)</option>
              <option value={3000}>3,000 ms (Maximum 3s)</option>
            </select>
          </div>
        )}

        {/* Personality Presets */}
        {showPersonality && (
          <div className="space-y-1.5">
            <label
              htmlFor={`${idPrefix}-personality`}
              className="text-xs font-mono uppercase tracking-wider text-text-secondary"
            >
              Style / Personality
            </label>
            <select
              id={`${idPrefix}-personality`}
              value={value.personality ?? 'balanced'}
              onChange={handlePersonalityChange}
              disabled={disabled}
              className={cn(
                'w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-sm text-text-primary',
                'focus:outline-none focus:ring-2 focus:ring-accent disabled:opacity-50'
              )}
            >
              {PERSONALITY_OPTIONS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Blunder Rate (Greedy) */}
        {showBlunderRate && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor={`${idPrefix}-blunder`}
                className="text-xs font-mono uppercase tracking-wider text-text-secondary"
              >
                Blunder Rate
              </label>
              <span className="text-xs font-mono text-accent">
                {Math.round((value.blunderRate ?? 0) * 100)}%
              </span>
            </div>
            <input
              id={`${idPrefix}-blunder`}
              type="range"
              min={0}
              max={0.5}
              step={0.05}
              value={value.blunderRate ?? 0}
              onChange={handleBlunderRateChange}
              disabled={disabled}
              className="w-full accent-accent cursor-pointer disabled:opacity-50"
            />
          </div>
        )}

        {/* Random Seed (Random) */}
        {showSeed && (
          <div className="space-y-1.5 sm:col-span-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor={`${idPrefix}-seed`}
                className="text-xs font-mono uppercase tracking-wider text-text-secondary"
              >
                Random Seed (Optional)
              </label>
              <span className="text-[10px] text-text-muted">
                {value.seed !== undefined ? `Seed: ${value.seed}` : 'Unseeded (Math.random)'}
              </span>
            </div>
            <input
              id={`${idPrefix}-seed`}
              type="number"
              placeholder="e.g. 42 (leave blank for unseeded)"
              value={value.seed !== undefined ? value.seed : ''}
              onChange={handleSeedChange}
              disabled={disabled}
              className={cn(
                'w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-sm text-text-primary',
                'focus:outline-none focus:ring-2 focus:ring-accent disabled:opacity-50',
                'placeholder:text-text-muted'
              )}
            />
            <p className="text-xs text-text-muted">
              Specify an integer seed for deterministic move reproduction, or leave empty for unseeded randomness.
            </p>
          </div>
        )}
      </div>

      {/* Advanced Toggles */}
      {(showMoveOrdering || showTransposition) && (
        <div className="pt-2 border-t border-border flex flex-wrap gap-4 text-xs">
          {showMoveOrdering && (
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                id={`${idPrefix}-move-ordering`}
                type="checkbox"
                checked={value.moveOrdering}
                onChange={handleMoveOrderingToggle}
                disabled={disabled}
                className="rounded border-border accent-accent h-4 w-4"
              />
              <span className="text-text-secondary">Center-First Move Ordering</span>
            </label>
          )}

          {showTransposition && (
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                id={`${idPrefix}-transposition`}
                type="checkbox"
                checked={value.useTranspositionTable ?? false}
                onChange={handleTranspositionToggle}
                disabled={disabled}
                className="rounded border-border accent-accent h-4 w-4"
              />
              <span className="text-text-secondary">Transposition Table (Zobrist)</span>
            </label>
          )}
        </div>
      )}

      {/* Validation alert if invalid */}
      {validationError && (
        <div
          role="alert"
          className="rounded-lg border border-error/40 bg-error/10 p-2.5 text-xs text-error"
        >
          {validationError}
        </div>
      )}
    </div>
  );
}
