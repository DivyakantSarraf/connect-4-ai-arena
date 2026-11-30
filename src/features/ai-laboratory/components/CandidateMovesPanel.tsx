import { useState, type ChangeEvent } from 'react';
import type { LaboratoryExperimentRow } from '../../../lib/export-report';
import { cn } from '../../../lib/utils';

export interface CandidateMovesPanelProps {
  results: LaboratoryExperimentRow[];
}

function formatNullable(value: number | null): string {
  return value === null ? 'N/A' : value.toLocaleString();
}

/**
 * Displays candidate move rankings and evaluation scores strictly tied
 * to a specific configuration and individual measured repetition.
 */
export function CandidateMovesPanel({ results }: CandidateMovesPanelProps) {
  const [selectedConfigId, setSelectedConfigId] = useState<string>(() => results[0]?.configId ?? '');
  const [selectedRepByConfig, setSelectedRepByConfig] = useState<Record<string, number>>({});

  if (results.length === 0) {
    return null;
  }

  const activeRow =
    results.find((r) => r.configId === selectedConfigId) ?? results[0];

  const desiredRep =
    selectedRepByConfig[activeRow.configId] ?? activeRow.representativeRunRepetition;

  const activeRun =
    activeRow.individualRuns.find((run) => run.repetition === desiredRep) ??
    activeRow.individualRuns.find(
      (run) => run.repetition === activeRow.representativeRunRepetition
    ) ??
    activeRow.individualRuns[0];

  const isRepRun = activeRun.repetition === activeRow.representativeRunRepetition;
  const repLabel = isRepRun
    ? activeRow.representativeRunType === 'upper-middle'
      ? 'Representative Upper-Middle Run'
      : 'Exact Median Run'
    : 'Individual Measured Run';

  const handleConfigChange = (e: ChangeEvent<HTMLSelectElement>) => {
    setSelectedConfigId(e.target.value);
  };

  const handleRunChange = (e: ChangeEvent<HTMLSelectElement>) => {
    const rep = Number(e.target.value);
    if (!Number.isNaN(rep)) {
      setSelectedRepByConfig((prev) => ({
        ...prev,
        [activeRow.configId]: rep,
      }));
    }
  };

  return (
    <section
      aria-labelledby="lab-candidates-heading"
      className="rounded-2xl border border-border bg-bg-surface p-4 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="lab-candidates-heading"
            className="text-sm font-semibold uppercase tracking-wide font-mono text-text-primary"
          >
            Traceable Candidate Move Analysis
          </h2>
          <p className="text-xs text-text-muted">
            Inspect candidate move scores from an exact configuration and measured repetition.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div>
            <label htmlFor="lab-candidate-config-select" className="sr-only">
              Select configuration
            </label>
            <select
              id="lab-candidate-config-select"
              value={activeRow.configId}
              onChange={handleConfigChange}
              className={cn(
                'rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary',
                'focus:outline-none focus:ring-2 focus:ring-accent'
              )}
            >
              {results.map((r) => (
                <option key={r.configId} value={r.configId}>
                  {r.configId}: {r.configName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="lab-candidate-run-select" className="sr-only">
              Select measured run
            </label>
            <select
              id="lab-candidate-run-select"
              value={activeRun.repetition}
              onChange={handleRunChange}
              className={cn(
                'rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs font-mono text-text-primary',
                'focus:outline-none focus:ring-2 focus:ring-accent'
              )}
            >
              {activeRow.individualRuns.map((run) => {
                const isRep = run.repetition === activeRow.representativeRunRepetition;
                return (
                  <option key={run.repetition} value={run.repetition}>
                    Run #{run.repetition} ({run.executionTimeMs.toFixed(2)} ms)
                    {isRep
                      ? activeRow.representativeRunType === 'upper-middle'
                        ? ' • Upper-middle'
                        : ' • Median'
                      : ''}
                  </option>
                );
              })}
            </select>
          </div>
        </div>
      </div>

      {/* Exact source run provenance + search metrics */}
      <div className="rounded-xl border border-border bg-bg-primary/70 p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs">
            <span className="rounded bg-accent/15 border border-accent/30 px-2 py-0.5 font-mono font-bold text-accent">
              {activeRow.configId}
            </span>
            <span className="font-mono font-semibold text-text-primary">
              Source: Run #{activeRun.repetition}
            </span>
            <span className="rounded-full border border-border bg-bg-surface px-2 py-0.5 text-[11px] text-text-secondary">
              {repLabel}
            </span>
          </div>

          <span className="text-xs font-mono text-text-primary">
            Selected Move: <strong>Column {activeRun.selectedColumn + 1}</strong> (Score:{' '}
            {activeRun.evaluationScore.toLocaleString()})
          </span>
        </div>

        <dl className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
          <div className="rounded-lg border border-border/60 bg-bg-surface p-2">
            <dt className="text-[11px] text-text-muted">Execution Time</dt>
            <dd className="font-mono font-semibold text-text-primary">
              {activeRun.executionTimeMs.toFixed(2)} ms
            </dd>
          </div>
          <div className="rounded-lg border border-border/60 bg-bg-surface p-2">
            <dt className="text-[11px] text-text-muted">Nodes Explored</dt>
            <dd className="font-mono font-semibold text-text-primary">
              {activeRun.nodesExplored.toLocaleString()}
            </dd>
          </div>
          <div className="rounded-lg border border-border/60 bg-bg-surface p-2">
            <dt className="text-[11px] text-text-muted">Nodes Pruned</dt>
            <dd className="font-mono font-semibold text-text-primary">
              {formatNullable(activeRun.nodesPruned)}
            </dd>
          </div>
          <div className="rounded-lg border border-border/60 bg-bg-surface p-2">
            <dt className="text-[11px] text-text-muted">Depth Reached</dt>
            <dd className="font-mono font-semibold text-text-primary">
              {formatNullable(activeRun.depthReached)}
            </dd>
          </div>
          <div className="rounded-lg border border-border/60 bg-bg-surface p-2">
            <dt className="text-[11px] text-text-muted">TT Hits</dt>
            <dd className="font-mono font-semibold text-text-primary">
              {formatNullable(activeRun.transpositionHits)}
            </dd>
          </div>
        </dl>
      </div>

      {/* Candidate list or genuine empty state */}
      {activeRun.topMoves.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-bg-primary/40 p-4 text-center text-xs text-text-muted">
          No candidate move data available for {activeRow.configId} Run #{activeRun.repetition}.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {activeRun.topMoves.map((candidate) => {
            const isSelected = candidate.column === activeRun.selectedColumn;
            return (
              <div
                key={`${activeRow.configId}-${activeRun.repetition}-${candidate.column}`}
                className={cn(
                  'rounded-xl border p-3 flex items-center justify-between gap-2',
                  isSelected
                    ? 'border-accent/60 bg-accent/10'
                    : 'border-border bg-bg-primary/50'
                )}
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-mono text-text-muted">
                      Rank #{candidate.rank}
                    </span>
                    {isSelected && (
                      <span className="rounded bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        Selected
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-semibold text-text-primary">
                    Column {candidate.column + 1}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] font-mono uppercase text-text-muted">Score</div>
                  <div className="text-sm font-mono font-bold text-text-primary">
                    {candidate.score.toLocaleString()}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
