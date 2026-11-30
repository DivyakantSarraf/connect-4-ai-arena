import { Download } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import type { AIConfig } from '../../../types/ai';
import type { Player } from '../../../types/game';
import type { PlayerBattleStats } from '../hooks/useAIBattle';

export interface BattleStatsPanelProps {
  player1Config: AIConfig;
  player2Config: AIConfig;
  stats: Record<Player, PlayerBattleStats>;
  moveCount: number;
  onExportJSON: () => void;
}

function formatAlgorithmLabel(config: AIConfig): string {
  const algo = config.algorithm;
  switch (algo) {
    case 'random':
      return config.seed !== undefined ? `Random (Seed: ${config.seed})` : 'Random (Unseeded)';
    case 'greedy':
      return config.blunderRate && config.blunderRate > 0
        ? `Greedy (Blunder: ${Math.round(config.blunderRate * 100)}%)`
        : 'Greedy (1-Ply)';
    case 'minimax':
      return `Minimax (Depth ${config.maxDepth})`;
    case 'alpha-beta':
      return `Alpha-Beta (Depth ${config.maxDepth}${config.useTranspositionTable ? ', TT' : ''})`;
    case 'iterative-deepening':
      return `Iterative Deepening (${config.timeLimitMs ?? 1500}ms)`;
  }
}

export function BattleStatsPanel({
  player1Config,
  player2Config,
  stats,
  moveCount,
  onExportJSON,
}: BattleStatsPanelProps) {
  const p1 = stats[1];
  const p2 = stats[2];

  const p1AvgTime = p1.moves > 0 ? Math.round(p1.totalTimeMs / p1.moves) : null;
  const p2AvgTime = p2.moves > 0 ? Math.round(p2.totalTimeMs / p2.moves) : null;

  return (
    <div className="rounded-xl border border-border bg-bg-surface p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <h2 className="text-sm font-semibold tracking-wide text-text-primary uppercase font-mono">
          Battle Analytics &amp; Stats
        </h2>
        <Button
          variant="secondary"
          size="sm"
          onClick={onExportJSON}
          disabled={moveCount === 0}
          title="Export complete match data and statistics as JSON"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Export JSON
        </Button>
      </div>

      {/* Side-by-side player analytics */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Player 1 (Red) */}
        <div className="rounded-lg border border-red-500/20 bg-bg-primary p-3.5 space-y-3">
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full bg-player1 shadow-sm shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h3 className="text-xs font-bold uppercase tracking-wider text-player1">
                Player 1 (Red)
              </h3>
              <p className="text-xs text-text-muted truncate">
                {formatAlgorithmLabel(player1Config)}
              </p>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded bg-bg-surface p-2 border border-border/50">
              <dt className="text-text-muted text-[11px]">Moves Played</dt>
              <dd className="font-mono font-medium text-text-primary text-sm">{p1.moves}</dd>
            </div>
            <div className="rounded bg-bg-surface p-2 border border-border/50">
              <dt className="text-text-muted text-[11px]">Avg Think Time</dt>
              <dd className="font-mono font-medium text-text-primary text-sm">
                {p1AvgTime !== null ? `${p1AvgTime} ms` : 'N/A'}
              </dd>
            </div>
            <div className="rounded bg-bg-surface p-2 border border-border/50">
              <dt className="text-text-muted text-[11px]">Nodes Explored</dt>
              <dd className="font-mono font-medium text-text-primary text-sm">
                {p1.totalNodesExplored.toLocaleString()}
              </dd>
            </div>
            <div className="rounded bg-bg-surface p-2 border border-border/50">
              <dt className="text-text-muted text-[11px]">Nodes Pruned</dt>
              <dd className="font-mono font-medium text-text-primary text-sm">
                {p1.totalNodesPruned !== null ? p1.totalNodesPruned.toLocaleString() : 'N/A'}
              </dd>
            </div>
            <div className="rounded bg-bg-surface p-2 border border-border/50 col-span-2">
              <dt className="text-text-muted text-[11px]">Transposition Table Hits</dt>
              <dd className="font-mono font-medium text-text-primary text-sm">
                {p1.transpositionHits !== null ? p1.transpositionHits.toLocaleString() : 'N/A'}
              </dd>
            </div>
          </dl>

          {p1.lastResult && (
            <div className="rounded bg-bg-surface p-2.5 border border-border/50 space-y-1">
              <span className="text-[11px] font-mono uppercase tracking-wider text-text-secondary">
                Last Move Explanation
              </span>
              <p className="text-xs text-text-muted italic">{p1.lastResult.explanation}</p>
            </div>
          )}
        </div>

        {/* Player 2 (Yellow) */}
        <div className="rounded-lg border border-yellow-500/20 bg-bg-primary p-3.5 space-y-3">
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full bg-player2 shadow-sm shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h3 className="text-xs font-bold uppercase tracking-wider text-player2">
                Player 2 (Yellow)
              </h3>
              <p className="text-xs text-text-muted truncate">
                {formatAlgorithmLabel(player2Config)}
              </p>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded bg-bg-surface p-2 border border-border/50">
              <dt className="text-text-muted text-[11px]">Moves Played</dt>
              <dd className="font-mono font-medium text-text-primary text-sm">{p2.moves}</dd>
            </div>
            <div className="rounded bg-bg-surface p-2 border border-border/50">
              <dt className="text-text-muted text-[11px]">Avg Think Time</dt>
              <dd className="font-mono font-medium text-text-primary text-sm">
                {p2AvgTime !== null ? `${p2AvgTime} ms` : 'N/A'}
              </dd>
            </div>
            <div className="rounded bg-bg-surface p-2 border border-border/50">
              <dt className="text-text-muted text-[11px]">Nodes Explored</dt>
              <dd className="font-mono font-medium text-text-primary text-sm">
                {p2.totalNodesExplored.toLocaleString()}
              </dd>
            </div>
            <div className="rounded bg-bg-surface p-2 border border-border/50">
              <dt className="text-text-muted text-[11px]">Nodes Pruned</dt>
              <dd className="font-mono font-medium text-text-primary text-sm">
                {p2.totalNodesPruned !== null ? p2.totalNodesPruned.toLocaleString() : 'N/A'}
              </dd>
            </div>
            <div className="rounded bg-bg-surface p-2 border border-border/50 col-span-2">
              <dt className="text-text-muted text-[11px]">Transposition Table Hits</dt>
              <dd className="font-mono font-medium text-text-primary text-sm">
                {p2.transpositionHits !== null ? p2.transpositionHits.toLocaleString() : 'N/A'}
              </dd>
            </div>
          </dl>

          {p2.lastResult && (
            <div className="rounded bg-bg-surface p-2.5 border border-border/50 space-y-1">
              <span className="text-[11px] font-mono uppercase tracking-wider text-text-secondary">
                Last Move Explanation
              </span>
              <p className="text-xs text-text-muted italic">{p2.lastResult.explanation}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
