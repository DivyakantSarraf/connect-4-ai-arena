import { Activity, Cpu, Lightbulb, Loader2 } from 'lucide-react';
import type { AIResult, CandidateMove } from '../../../types/ai';
import { cn } from '../../../lib/utils';

interface AIAnalysisPanelProps {
  isThinking: boolean;
  isHintLoading: boolean;
  lastAIResult: AIResult | null;
  hintResult: AIResult | null;
  aiError: string | null;
}

function CandidateMoveList({
  moves,
  label,
}: {
  moves: CandidateMove[];
  label: string;
}) {
  return (
    <div className="space-y-1.5">
      <h4 className="text-xs font-mono uppercase tracking-wider text-text-muted">
        {label}
      </h4>
      <ul className="space-y-1.5">
        {moves.map((m) => (
          <li
            key={m.column}
            className={cn(
              'flex items-center justify-between rounded-lg border px-3 py-1.5 text-xs',
              m.rank === 1
                ? 'border-accent/40 bg-accent/10 text-text-primary'
                : 'border-border bg-bg-primary/60 text-text-secondary'
            )}
          >
            <span className="font-medium">
              #{m.rank} • Column {m.column + 1}
            </span>
            <span className="font-mono">{m.score.toLocaleString()}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Displays real AI decision data: thinking state, move explanation,
 * top-3 candidate moves, search performance metrics, and optional hint output.
 */
export function AIAnalysisPanel({
  isThinking,
  isHintLoading,
  lastAIResult,
  hintResult,
  aiError,
}: AIAnalysisPanelProps) {
  return (
    <aside
      aria-label="AI Analysis Panel"
      className="rounded-xl border border-border bg-bg-surface p-4 space-y-4"
    >
      <div className="flex items-center justify-between border-b border-border pb-3">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-accent" aria-hidden="true" />
          <h2 className="font-display text-sm font-semibold text-text-primary">
            AI Decision Inspector
          </h2>
        </div>

        {isThinking && (
          <span className="inline-flex items-center gap-1.5 text-xs font-mono text-accent">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            Thinking...
          </span>
        )}
      </div>

      {aiError && (
        <div
          role="alert"
          className="rounded-lg border border-error/40 bg-error/10 p-3 text-xs text-error"
        >
          {aiError}
        </div>
      )}

      {/* Optional Hint Section */}
      {(isHintLoading || hintResult) && (
        <div className="rounded-lg border border-success/40 bg-success/10 p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-success">
              <Lightbulb className="h-4 w-4" aria-hidden="true" />
              {isHintLoading
                ? 'Analyzing best hint...'
                : `Suggested Move: Column ${hintResult!.column + 1}`}
            </span>
            {hintResult && (
              <span className="font-mono text-[11px] text-text-secondary">
                Depth {hintResult.stats.depthReached}
              </span>
            )}
          </div>
          {hintResult && (
            <>
              <p className="text-xs text-text-secondary">{hintResult.explanation}</p>
              <CandidateMoveList
                moves={hintResult.stats.topMoves}
                label="Top 3 Hint Candidates"
              />
            </>
          )}
        </div>
      )}

      {/* Last AI Move Analysis */}
      {lastAIResult ? (
        <div className="space-y-4">
          <div className="space-y-1">
            <h3 className="text-xs font-mono uppercase tracking-wider text-text-muted">
              Last AI Reasoning
            </h3>
            <p className="text-xs text-text-secondary leading-relaxed">
              {lastAIResult.explanation}
            </p>
          </div>

          <CandidateMoveList
            moves={lastAIResult.stats.topMoves}
            label="Top 3 Candidate Moves"
          />

          <div className="space-y-1.5">
            <h3 className="text-xs font-mono uppercase tracking-wider text-text-muted flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              Search Metrics
            </h3>
            <dl className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg bg-bg-primary/60 border border-border p-2.5">
                <dt className="text-text-muted">Nodes Explored</dt>
                <dd className="font-mono font-semibold text-text-primary mt-0.5">
                  {lastAIResult.stats.nodesExplored.toLocaleString()}
                </dd>
              </div>
              <div className="rounded-lg bg-bg-primary/60 border border-border p-2.5">
                <dt className="text-text-muted">Nodes Pruned</dt>
                <dd className="font-mono font-semibold text-text-primary mt-0.5">
                  {lastAIResult.stats.nodesPruned.toLocaleString()}
                </dd>
              </div>
              <div className="rounded-lg bg-bg-primary/60 border border-border p-2.5">
                <dt className="text-text-muted">Depth Reached</dt>
                <dd className="font-mono font-semibold text-text-primary mt-0.5">
                  {lastAIResult.stats.depthReached}
                </dd>
              </div>
              <div className="rounded-lg bg-bg-primary/60 border border-border p-2.5">
                <dt className="text-text-muted">Execution Time</dt>
                <dd className="font-mono font-semibold text-text-primary mt-0.5">
                  {lastAIResult.stats.executionTimeMs.toFixed(1)} ms
                </dd>
              </div>
              <div className="rounded-lg bg-bg-primary/60 border border-border p-2.5">
                <dt className="text-text-muted">Eval Score</dt>
                <dd className="font-mono font-semibold text-text-primary mt-0.5">
                  {lastAIResult.stats.evaluationScore.toLocaleString()}
                </dd>
              </div>
              {lastAIResult.stats.transpositionHits !== undefined && (
                <div className="rounded-lg bg-bg-primary/60 border border-border p-2.5">
                  <dt className="text-text-muted">TT Hits</dt>
                  <dd className="font-mono font-semibold text-text-primary mt-0.5">
                    {lastAIResult.stats.transpositionHits.toLocaleString()}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </div>
      ) : (
        <p className="text-xs text-text-muted">
          Make a move (or let the AI start on rematch) to inspect real search statistics,
          evaluation scores, and top candidate columns.
        </p>
      )}
    </aside>
  );
}
