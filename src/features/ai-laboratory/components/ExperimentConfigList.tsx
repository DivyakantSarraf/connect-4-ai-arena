import { Lock, Plus, Trash2 } from 'lucide-react';
import { AIConfigForm } from '../../../components/ai/AIConfigForm';
import { Button } from '../../../components/ui/Button';
import { cn } from '../../../lib/utils';
import type { AIConfig } from '../../../types/ai';
import {
  MAX_LAB_CONFIGS,
  MIN_LAB_CONFIGS,
  type LabExperimentConfig,
} from '../hooks/useAILaboratory';

export interface ExperimentConfigListProps {
  configs: LabExperimentConfig[];
  disabled?: boolean;
  onAdd: () => void;
  onRemove: (id: string) => void;
  onUpdateConfig: (id: string, config: AIConfig) => void;
  onUpdateName: (id: string, name: string) => void;
}

function summarizeConfig(config: AIConfig): string {
  switch (config.algorithm) {
    case 'random':
      return config.seed !== undefined ? `Random • Seed ${config.seed}` : 'Random • Unseeded';
    case 'greedy':
      return `Greedy • Blunder ${Math.round((config.blunderRate ?? 0) * 100)}% • ${config.personality ?? 'balanced'}`;
    case 'minimax':
      return `Minimax • Depth ${config.maxDepth} • ${config.personality ?? 'balanced'}`;
    case 'alpha-beta':
      return `Alpha-Beta • Depth ${config.maxDepth} • Ordering ${config.moveOrdering ? 'On' : 'Off'} • TT ${config.useTranspositionTable ? 'On' : 'Off'}`;
    case 'iterative-deepening':
      return `Iterative Deepening • Max Depth ${config.maxDepth} • ${config.timeLimitMs ?? 1500}ms • TT ${config.useTranspositionTable ? 'On' : 'Off'}`;
  }
}

/**
 * Manages 2–4 AI configurations for side-by-side Laboratory benchmarking,
 * reusing the shared `AIConfigForm` and locking edits while experiments run.
 */
export function ExperimentConfigList({
  configs,
  disabled = false,
  onAdd,
  onRemove,
  onUpdateConfig,
  onUpdateName,
}: ExperimentConfigListProps) {
  const canAdd = !disabled && configs.length < MAX_LAB_CONFIGS;
  const canRemove = !disabled && configs.length > MIN_LAB_CONFIGS;

  return (
    <section
      aria-labelledby="lab-configs-heading"
      className="rounded-2xl border border-border bg-bg-surface p-4 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h2
            id="lab-configs-heading"
            className="text-sm font-semibold uppercase tracking-wide font-mono text-text-primary"
          >
            AI Configurations ({configs.length} / {MAX_LAB_CONFIGS})
          </h2>
          {disabled && (
            <span className="inline-flex items-center gap-1 rounded-full border border-warning/30 bg-warning/10 px-2.5 py-0.5 text-xs text-warning">
              <Lock className="h-3 w-3" aria-hidden="true" />
              Locked during experiment
            </span>
          )}
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={onAdd}
          disabled={!canAdd}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Configuration
        </Button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {configs.map((entry) => (
          <div
            key={entry.id}
            className="rounded-xl border border-border bg-bg-primary/60 p-3.5 space-y-3"
          >
            {/* Card header: Stable ID, editable name, and remove button */}
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-accent/15 border border-accent/30 px-2 py-0.5 text-xs font-mono font-bold text-accent shrink-0">
                {entry.id}
              </span>
              <input
                type="text"
                aria-label={`Configuration ${entry.id} name`}
                value={entry.name}
                onChange={(e) => onUpdateName(entry.id, e.target.value)}
                disabled={disabled}
                className={cn(
                  'flex-1 min-w-0 rounded-lg border border-border bg-bg-primary px-2.5 py-1 text-sm font-medium text-text-primary',
                  'focus:outline-none focus:ring-2 focus:ring-accent disabled:opacity-50'
                )}
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onRemove(entry.id)}
                disabled={!canRemove}
                aria-label={`Remove configuration ${entry.id}`}
                title={
                  configs.length <= MIN_LAB_CONFIGS
                    ? `At least ${MIN_LAB_CONFIGS} configurations are required`
                    : `Remove ${entry.id}`
                }
              >
                <Trash2 className="h-4 w-4 text-text-muted hover:text-error" aria-hidden="true" />
              </Button>
            </div>

            {/* Summary badge */}
            <p className="text-xs font-mono text-text-muted truncate" title={summarizeConfig(entry.config)}>
              {summarizeConfig(entry.config)}
            </p>

            {/* Shared AIConfigForm */}
            <AIConfigForm
              value={entry.config}
              onChange={(nextConfig) => onUpdateConfig(entry.id, nextConfig)}
              disabled={disabled}
              idPrefix={`lab-config-${entry.id}`}
              compact
            />
          </div>
        ))}
      </div>
    </section>
  );
}
