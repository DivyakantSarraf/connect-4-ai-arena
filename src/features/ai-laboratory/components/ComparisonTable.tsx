import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { LaboratoryExperimentReport, LaboratoryExperimentRow } from '../../../lib/export-report';
import { cn } from '../../../lib/utils';

export interface ComparisonTableProps {
  report: LaboratoryExperimentReport;
}

function formatMs(ms: number): string {
  return `${ms.toFixed(2)} ms`;
}

function NullableMetric({ value }: { value: number | null }) {
  if (value === null) {
    return (
      <span
        className="inline-block rounded bg-bg-primary px-1.5 py-0.5 text-[11px] font-mono text-text-muted border border-border/60"
        title="Not applicable for this configuration"
      >
        N/A
      </span>
    );
  }
  return <span className="font-mono text-text-primary">{value.toLocaleString()}</span>;
}

function RepresentativeBadge({ row }: { row: LaboratoryExperimentRow }) {
  const isUpperMiddle = row.representativeRunType === 'upper-middle';
  return (
    <div className="flex flex-col gap-0.5">
      <span className="font-mono text-xs font-semibold text-text-primary">
        Run #{row.representativeRunRepetition}
      </span>
      <span
        className={cn(
          'inline-block w-fit rounded px-1.5 py-0.5 text-[10px] font-medium',
          isUpperMiddle
            ? 'bg-warning/15 text-warning border border-warning/30'
            : 'bg-accent/15 text-accent border border-accent/30'
        )}
      >
        {isUpperMiddle ? 'Upper-middle' : 'Exact median'}
      </span>
    </div>
  );
}

/**
 * Displays aggregate and per-run Laboratory benchmark comparison metrics,
 * preserving N/A vs genuine 0 and representative-run provenance.
 */
export function ComparisonTable({ report }: ComparisonTableProps) {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const toggleExpand = (configId: string) => {
    setExpandedIds((prev) => ({ ...prev, [configId]: !prev[configId] }));
  };

  const hasEvenRepetitions = report.protocol.repetitions % 2 === 0;

  return (
    <section
      aria-labelledby="lab-comparison-table-heading"
      className="rounded-2xl border border-border bg-bg-surface p-4 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2
            id="lab-comparison-table-heading"
            className="text-sm font-semibold uppercase tracking-wide font-mono text-text-primary"
          >
            Benchmark Comparison Table
          </h2>
          <p className="text-xs text-text-muted">
            Protocol: {report.protocol.warmupRuns} warm-up (excluded) •{' '}
            {report.protocol.repetitions} measured repetition
            {report.protocol.repetitions === 1 ? '' : 's'} ({report.protocol.executionOrder} order)
          </p>
        </div>

        <span className="text-xs font-mono text-text-secondary">
          Position: {report.position.name} (Side to move: Player {report.position.sideToMove})
        </span>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-bg-primary text-text-secondary font-mono uppercase tracking-wider border-b border-border">
            <tr>
              <th scope="col" className="px-3 py-2.5">Configuration</th>
              <th scope="col" className="px-3 py-2.5">Rep. Run</th>
              <th scope="col" className="px-3 py-2.5">Median Time</th>
              <th scope="col" className="px-3 py-2.5">Min – Max Time</th>
              <th scope="col" className="px-3 py-2.5">Nodes Explored</th>
              <th scope="col" className="px-3 py-2.5">Nodes Pruned</th>
              <th scope="col" className="px-3 py-2.5">Depth Reached</th>
              <th scope="col" className="px-3 py-2.5">TT Hits</th>
              <th scope="col" className="px-3 py-2.5">Selected Col</th>
              <th scope="col" className="px-3 py-2.5">Eval Score</th>
              <th scope="col" className="px-3 py-2.5 text-right">Runs</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border bg-bg-surface">
            {report.results.map((row) => {
              const isExpanded = Boolean(expandedIds[row.configId]);
              return (
                <FragmentRows
                  key={row.configId}
                  row={row}
                  isExpanded={isExpanded}
                  onToggle={() => toggleExpand(row.configId)}
                />
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="text-[11px] text-text-muted leading-relaxed">
        {hasEvenRepetitions ? (
          <>
            <strong>Note on even repetitions ({report.protocol.repetitions}):</strong>{' '}
            Median Time is the mathematical average of the two middle sorted runs. Nodes, Depth, TT
            Hits, Selected Column, and Evaluation Score are sourced from the{' '}
            <strong>representative upper-middle run</strong>.
          </>
        ) : (
          <>
            <strong>Note on representative run:</strong> Summary search metrics (Nodes, Depth, TT
            Hits, Selected Column, Evaluation Score) are sourced from the{' '}
            <strong>exact median run</strong>.
          </>
        )}{' '}
        <span className="font-mono">N/A</span> indicates an inapplicable metric (distinct from{' '}
        <span className="font-mono">0</span>).
      </p>
    </section>
  );
}

function FragmentRows({
  row,
  isExpanded,
  onToggle,
}: {
  row: LaboratoryExperimentRow;
  isExpanded: boolean;
  onToggle: () => void;
}) {
  return (
    <>
      <tr className="hover:bg-bg-elevated/40 transition-colors">
        <td className="px-3 py-2.5">
          <div className="flex items-center gap-2">
            <span className="rounded bg-accent/15 border border-accent/30 px-1.5 py-0.5 font-mono font-bold text-accent">
              {row.configId}
            </span>
            <div>
              <div className="font-medium text-text-primary">{row.configName}</div>
              <div className="text-[11px] font-mono text-text-muted">{row.config.algorithm}</div>
            </div>
          </div>
        </td>
        <td className="px-3 py-2.5">
          <RepresentativeBadge row={row} />
        </td>
        <td className="px-3 py-2.5 font-mono font-semibold text-text-primary whitespace-nowrap">
          {formatMs(row.medianTimeMs)}
        </td>
        <td className="px-3 py-2.5 font-mono text-text-secondary whitespace-nowrap">
          {formatMs(row.minTimeMs)} – {formatMs(row.maxTimeMs)}
        </td>
        <td className="px-3 py-2.5 font-mono text-text-primary">
          {row.nodesExplored.toLocaleString()}
        </td>
        <td className="px-3 py-2.5">
          <NullableMetric value={row.nodesPruned} />
        </td>
        <td className="px-3 py-2.5">
          <NullableMetric value={row.depthReached} />
        </td>
        <td className="px-3 py-2.5">
          <NullableMetric value={row.transpositionHits} />
        </td>
        <td className="px-3 py-2.5 font-mono text-text-primary whitespace-nowrap">
          Col {row.selectedColumn + 1}
        </td>
        <td className="px-3 py-2.5 font-mono text-text-primary">
          {row.evaluationScore.toLocaleString()}
        </td>
        <td className="px-3 py-2.5 text-right">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={isExpanded}
            aria-label={`${isExpanded ? 'Hide' : 'Show'} individual runs for ${row.configId}`}
            className="inline-flex items-center gap-1 rounded-md border border-border bg-bg-primary px-2 py-1 text-[11px] font-medium text-text-secondary hover:text-text-primary hover:border-accent/50 cursor-pointer"
          >
            {isExpanded ? (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {row.individualRuns.length} run{row.individualRuns.length === 1 ? '' : 's'}
          </button>
        </td>
      </tr>

      {isExpanded && (
        <tr className="bg-bg-primary/60">
          <td colSpan={11} className="px-4 py-3">
            <div className="text-[11px] font-mono uppercase tracking-wider text-text-secondary mb-2">
              Individual Measured Runs — {row.configId} ({row.configName})
            </div>
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-left text-[11px] border-collapse">
                <thead className="bg-bg-surface text-text-muted font-mono border-b border-border">
                  <tr>
                    <th scope="col" className="px-2.5 py-1.5">Repetition</th>
                    <th scope="col" className="px-2.5 py-1.5">Time (ms)</th>
                    <th scope="col" className="px-2.5 py-1.5">Nodes Explored</th>
                    <th scope="col" className="px-2.5 py-1.5">Nodes Pruned</th>
                    <th scope="col" className="px-2.5 py-1.5">Depth</th>
                    <th scope="col" className="px-2.5 py-1.5">TT Hits</th>
                    <th scope="col" className="px-2.5 py-1.5">Selected Col</th>
                    <th scope="col" className="px-2.5 py-1.5">Eval Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {row.individualRuns.map((run) => {
                    const isRep = run.repetition === row.representativeRunRepetition;
                    return (
                      <tr
                        key={run.repetition}
                        className={cn(isRep && 'bg-accent/5')}
                      >
                        <td className="px-2.5 py-1.5 font-mono text-text-primary">
                          Run #{run.repetition}
                          {isRep && (
                            <span className="ml-1.5 rounded bg-accent/15 px-1 py-0.5 text-[10px] text-accent">
                              {row.representativeRunType === 'upper-middle'
                                ? 'Upper-middle'
                                : 'Median'}
                            </span>
                          )}
                        </td>
                        <td className="px-2.5 py-1.5 font-mono text-text-primary">
                          {formatMs(run.executionTimeMs)}
                        </td>
                        <td className="px-2.5 py-1.5 font-mono text-text-primary">
                          {run.nodesExplored.toLocaleString()}
                        </td>
                        <td className="px-2.5 py-1.5">
                          <NullableMetric value={run.nodesPruned} />
                        </td>
                        <td className="px-2.5 py-1.5">
                          <NullableMetric value={run.depthReached} />
                        </td>
                        <td className="px-2.5 py-1.5">
                          <NullableMetric value={run.transpositionHits} />
                        </td>
                        <td className="px-2.5 py-1.5 font-mono text-text-primary">
                          Col {run.selectedColumn + 1}
                        </td>
                        <td className="px-2.5 py-1.5 font-mono text-text-primary">
                          {run.evaluationScore.toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
