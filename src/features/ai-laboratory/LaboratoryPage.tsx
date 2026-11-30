import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Download,
  FlaskConical,
  LogOut,
  Play,
  RotateCcw,
  Square,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { buttonVariants } from '../../components/ui/buttonVariants';
import { cn } from '../../lib/utils';
import { CandidateMovesPanel } from './components/CandidateMovesPanel';
import { ComparisonCharts } from './components/ComparisonCharts';
import { ComparisonTable } from './components/ComparisonTable';
import { ExperimentConfigList } from './components/ExperimentConfigList';
import { PositionSelector } from './components/PositionSelector';
import {
  REPETITION_OPTIONS,
  useAILaboratory,
  type AILaboratoryServices,
  type RepetitionCount,
} from './hooks/useAILaboratory';

/**
 * AI Laboratory page for reproducible, side-by-side benchmarking of 2–4 AI
 * configurations on an identical Connect Four board position.
 */
export function LaboratoryPage({ services }: { services?: AILaboratoryServices }) {
  const {
    positionId,
    positionName,
    moves,
    board,
    sideToMove,
    winner,
    isTerminal,
    positionError,
    configs,
    repetitions,
    isRunning,
    progress,
    report,
    error,
    selectPreset,
    dropBoardColumn,
    undoLastMove,
    clearBoard,
    applyMoveSequence,
    addConfig,
    removeConfig,
    updateConfig,
    updateConfigName,
    setRepetitions,
    runExperiment,
    cancelExperiment,
    exportJSON,
    exportCSV,
  } = useAILaboratory(services);

  const progressPct =
    progress && progress.totalSteps > 0
      ? Math.round((progress.currentStep / progress.totalSteps) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-text-primary flex items-center gap-2">
            <FlaskConical className="h-6 w-6 text-accent" aria-hidden="true" />
            AI Laboratory
          </h1>
          <p className="text-sm text-text-secondary">
            Benchmark 2–4 AI configurations on identical board positions with warm-up exclusion,
            rotated repetition order, and reproducible exports.
          </p>
        </div>

        <Link to="/" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Exit
        </Link>
      </div>

      {/* Top Grid: Position Setup + Configuration List */}
      <div className="grid gap-6 lg:grid-cols-[440px_minmax(0,1fr)] items-start">
        <PositionSelector
          positionId={positionId}
          positionName={positionName}
          moves={moves}
          board={board}
          sideToMove={sideToMove}
          winner={winner}
          isTerminal={isTerminal}
          positionError={positionError}
          disabled={isRunning}
          onSelectPreset={selectPreset}
          onDropColumn={dropBoardColumn}
          onUndo={undoLastMove}
          onClear={clearBoard}
          onApplySequence={applyMoveSequence}
        />

        <div className="space-y-6">
          <ExperimentConfigList
            configs={configs}
            disabled={isRunning}
            onAdd={addConfig}
            onRemove={removeConfig}
            onUpdateConfig={updateConfig}
            onUpdateName={updateConfigName}
          />

          {/* Benchmark Protocol & Execution Controls */}
          <section
            aria-labelledby="lab-protocol-heading"
            className="rounded-2xl border border-border bg-bg-surface p-4 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2
                  id="lab-protocol-heading"
                  className="text-sm font-semibold uppercase tracking-wide font-mono text-text-primary"
                >
                  Benchmark Protocol &amp; Runner
                </h2>
                <p className="text-xs text-text-muted">
                  1 discarded warm-up run per config • sequential Web Worker execution • rotated order
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono uppercase tracking-wider text-text-secondary">
                    Repetitions
                  </span>
                  <div
                    role="radiogroup"
                    aria-label="Measured Repetitions"
                    className="inline-flex rounded-lg bg-bg-primary p-1 border border-border"
                  >
                    {REPETITION_OPTIONS.map((rep) => {
                      const selected = repetitions === rep;
                      return (
                        <button
                          key={rep}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          disabled={isRunning}
                          onClick={() => setRepetitions(rep as RepetitionCount)}
                          className={cn(
                            'rounded-md px-2.5 py-1 text-xs font-mono font-medium transition-colors cursor-pointer min-h-[28px]',
                            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 disabled:cursor-not-allowed',
                            selected
                              ? 'bg-accent text-white shadow-sm'
                              : 'text-text-secondary hover:text-text-primary'
                          )}
                        >
                          {rep}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {!isRunning ? (
                  <Button
                    type="button"
                    variant="primary"
                    size="md"
                    disabled={isTerminal}
                    onClick={() => {
                      void runExperiment();
                    }}
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    Run Benchmark
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    onClick={cancelExperiment}
                  >
                    <Square className="h-4 w-4" aria-hidden="true" />
                    Cancel Benchmark
                  </Button>
                )}
              </div>
            </div>

            {/* Live Progress Indicator */}
            {isRunning && progress && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-xl border border-accent/30 bg-accent/10 p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-semibold text-accent">
                    {progress.phase === 'warmup'
                      ? `Warm-up Run (Excluded) • Config ${progress.currentConfigId}`
                      : `Measured Repetition #${progress.currentRepetition} • Config ${progress.currentConfigId}`}
                  </span>
                  <span className="font-mono text-text-secondary">
                    Step {progress.currentStep} / {progress.totalSteps} ({progressPct}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-bg-primary border border-border">
                  <div
                    className="h-full bg-accent transition-all duration-150"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            )}

            {/* Error State with Safe Retry */}
            {error && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-error/40 bg-error/10 px-4 py-3 text-xs text-error"
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
                {!isRunning && !isTerminal && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      void runExperiment();
                    }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Retry Benchmark
                  </Button>
                )}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Results Section or Empty State */}
      {!report ? (
        <div className="rounded-2xl border border-dashed border-border bg-bg-surface/40 p-8 text-center space-y-1.5">
          <p className="text-sm font-medium text-text-primary">No benchmark results yet</p>
          <p className="text-xs text-text-muted">
            Select a board position and 2–4 AI configurations, then click{' '}
            <strong>Run Benchmark</strong> to measure timings, search nodes, and candidate moves.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Export & Reproducibility Metadata Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-bg-surface p-4">
            <div className="space-y-0.5 text-xs">
              <div className="font-semibold text-text-primary">
                Experiment Completed ({new Date(report.exportedAt).toLocaleTimeString()})
              </div>
              <div className="font-mono text-[11px] text-text-muted">
                Warmup: [{report.protocol.warmupOrder.join(' → ')}] • Rotated Order:{' '}
                {report.protocol.repetitionOrders
                  .map((r) => `Rep ${r.repetition}: [${r.order.join(' → ')}]`)
                  .join(' | ')}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={exportJSON}>
                <Download className="h-4 w-4" aria-hidden="true" />
                Export JSON
              </Button>
              <Button type="button" variant="secondary" size="sm" onClick={exportCSV}>
                <Download className="h-4 w-4" aria-hidden="true" />
                Export CSV
              </Button>
            </div>
          </div>

          <ComparisonTable report={report} />

          <CandidateMovesPanel results={report.results} />

          <ComparisonCharts results={report.results} />
        </div>
      )}
    </div>
  );
}

export default LaboratoryPage;
