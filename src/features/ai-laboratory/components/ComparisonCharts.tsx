import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { LaboratoryExperimentRow } from '../../../lib/export-report';

export interface ComparisonChartsProps {
  results: LaboratoryExperimentRow[];
}

/**
 * Recharts visualizations comparing Laboratory configurations:
 * 1. Median execution time (ms)
 * 2. Nodes explored
 * 3. Nodes explored vs nodes pruned (strictly for pruning-enabled algorithms)
 */
export function ComparisonCharts({ results }: ComparisonChartsProps) {
  if (results.length === 0) {
    return null;
  }

  const timeAndNodesData = results.map((row) => ({
    label: `${row.configId} (${row.config.algorithm})`,
    medianTimeMs: Number(row.medianTimeMs.toFixed(2)),
    nodesExplored: row.nodesExplored,
  }));

  const pruningApplicableRows = results.filter((row) => row.nodesPruned !== null);
  const pruningInapplicableRows = results.filter((row) => row.nodesPruned === null);

  const pruningChartData = pruningApplicableRows.map((row) => ({
    label: `${row.configId} (${row.config.algorithm})`,
    nodesExplored: row.nodesExplored,
    nodesPruned: row.nodesPruned,
  }));

  return (
    <section
      aria-labelledby="lab-charts-heading"
      className="rounded-2xl border border-border bg-bg-surface p-4 space-y-5"
    >
      <div>
        <h2
          id="lab-charts-heading"
          className="text-sm font-semibold uppercase tracking-wide font-mono text-text-primary"
        >
          Performance Visualizations
        </h2>
        <p className="text-xs text-text-muted">
          Visual comparison of median runtime and search-tree efficiency across configurations.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Chart 1: Median Execution Time (ms) */}
        <div className="rounded-xl border border-border bg-bg-primary/60 p-3.5 space-y-2">
          <h3 className="text-xs font-mono uppercase tracking-wider text-text-secondary">
            Median Execution Time (ms)
          </h3>
          <div className="h-[240px] w-full" data-testid="chart-median-time">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={timeAndNodesData} margin={{ top: 10, right: 16, left: 4, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <YAxis unit=" ms" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <Tooltip
                  formatter={(value) => [`${Number(value).toFixed(2)} ms`, 'Median Time']}
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="medianTimeMs" name="Median Time (ms)" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Nodes Explored */}
        <div className="rounded-xl border border-border bg-bg-primary/60 p-3.5 space-y-2">
          <h3 className="text-xs font-mono uppercase tracking-wider text-text-secondary">
            Nodes Explored (Representative Run)
          </h3>
          <div className="h-[240px] w-full" data-testid="chart-nodes-explored">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={timeAndNodesData} margin={{ top: 10, right: 16, left: 4, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <Tooltip
                  formatter={(value) => [Number(value).toLocaleString(), 'Nodes Explored']}
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="nodesExplored" name="Nodes Explored" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Chart 3: Nodes Explored vs Nodes Pruned (only where pruning is applicable) */}
      <div className="rounded-xl border border-border bg-bg-primary/60 p-3.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-mono uppercase tracking-wider text-text-secondary">
            Nodes Explored vs Nodes Pruned (Pruning Algorithms Only)
          </h3>
          {pruningInapplicableRows.length > 0 && (
            <span className="text-[11px] font-mono text-text-muted">
              Excluded (Pruning N/A): {pruningInapplicableRows.map((r) => r.configId).join(', ')}
            </span>
          )}
        </div>

        {pruningChartData.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-text-muted">
            Pruning comparison is not applicable: none of the selected configurations use Alpha-Beta pruning.
          </div>
        ) : (
          <div className="h-[240px] w-full" data-testid="chart-explored-vs-pruned">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={pruningChartData} margin={{ top: 10, right: 16, left: 4, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <Tooltip
                  formatter={(value, name) => [Number(value).toLocaleString(), String(name)]}
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="nodesExplored" name="Nodes Explored" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                <Bar dataKey="nodesPruned" name="Nodes Pruned" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </section>
  );
}
