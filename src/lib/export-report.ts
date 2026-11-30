import type { AIConfig, CandidateMove } from '../types/ai';
import type { Player } from '../types/game';

export interface EnvironmentMetadata {
  userAgent: string;
  platform: string;
  hardwareConcurrency?: number;
}

export interface PositionMetadata {
  id?: string;
  name: string;
  moves: number[];
  sideToMove: Player;
}

export interface IndividualRunMetrics {
  repetition: number;
  executionTimeMs: number;
  nodesExplored: number;
  nodesPruned: number | null;
  depthReached: number | null;
  transpositionHits: number | null;
  evaluationScore: number;
  selectedColumn: number;
  topMoves: CandidateMove[];
}

export interface RepetitionOrderRecord {
  repetition: number;
  order: string[];
}

export interface BenchmarkProtocol {
  warmupRuns: number;
  repetitions: number;
  executionOrder: 'rotated' | 'sequential';
  warmupOrder: string[];
  repetitionOrders: RepetitionOrderRecord[];
}

export interface LaboratoryExperimentRow {
  configId: string;
  configName: string;
  config: AIConfig;
  representativeRunRepetition: number;
  representativeRunType: 'exact-median' | 'upper-middle';
  selectedColumn: number;
  evaluationScore: number;
  nodesExplored: number;
  nodesPruned: number | null;
  depthReached: number | null;
  transpositionHits: number | null;
  individualRuns: IndividualRunMetrics[];
  individualRunsMs: number[];
  medianTimeMs: number;
  minTimeMs: number;
  maxTimeMs: number;
  topMoves: CandidateMove[];
}

export interface LaboratoryExperimentReport {
  exportedAt: string;
  environment: EnvironmentMetadata;
  position: PositionMetadata;
  protocol: BenchmarkProtocol;
  results: LaboratoryExperimentRow[];
}

export interface AIBattleMoveRecord {
  moveNumber: number;
  player: Player;
  col: number;
  timeMs: number;
  nodesExplored: number;
  depthReached: number | null;
}

export interface AIBattleMatchReport {
  exportedAt: string;
  environment: EnvironmentMetadata;
  match: {
    player1Config: AIConfig;
    player2Config: AIConfig;
    winner: Player | 'draw' | null;
    moveCount: number;
    moveHistory: AIBattleMoveRecord[];
  };
}

/**
 * Safely inspects browser environment to extract hardware and browser platform metadata.
 */
export function getEnvironmentMetadata(): EnvironmentMetadata {
  if (typeof navigator === 'undefined') {
    return {
      userAgent: 'Unknown (Non-browser environment)',
      platform: 'Unknown',
      hardwareConcurrency: undefined,
    };
  }

  const nav = navigator as Navigator & {
    userAgentData?: { platform?: string };
  };

  return {
    userAgent: navigator.userAgent || 'Unknown',
    platform: nav.userAgentData?.platform || navigator.platform || 'Unknown',
    hardwareConcurrency: navigator.hardwareConcurrency,
  };
}

/**
 * RFC 4180 compliant CSV field escaping.
 * Null/undefined become 'N/A'.
 * Values containing commas, quotes, or newlines are enclosed in double quotes.
 */
export function escapeCSV(val: unknown): string {
  if (val === null || val === undefined) {
    return 'N/A';
  }
  const str = String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Formats any JS report object as pretty JSON.
 */
export function formatReportJSON(data: unknown): string {
  return JSON.stringify(data, null, 2);
}

/**
 * Formats a Laboratory experiment report as structured CSV with reproducibility metadata.
 */
export function formatLaboratoryCSV(report: LaboratoryExperimentReport): string {
  const lines: string[] = [];

  // Metadata comments header
  lines.push(`# Connect Four AI Laboratory Experiment Report`);
  lines.push(`# Exported At: ${report.exportedAt}`);
  lines.push(`# Platform: ${escapeCSV(report.environment.platform)} | UserAgent: ${escapeCSV(report.environment.userAgent)} | Concurrency: ${escapeCSV(report.environment.hardwareConcurrency ?? 'N/A')}`);
  lines.push(`# Position: ${escapeCSV(report.position.name)} (ID: ${escapeCSV(report.position.id ?? 'custom')}, Moves: [${report.position.moves.join(' ')}], SideToMove: Player ${report.position.sideToMove})`);
  const repOrdersStr = report.protocol.repetitionOrders
    .map((r) => `Rep${r.repetition}:[${r.order.join('>')}]`)
    .join('; ');
  lines.push(`# Protocol: Repetitions=${report.protocol.repetitions}, WarmupRuns=${report.protocol.warmupRuns}, ExecutionOrder=${report.protocol.executionOrder}`);
  lines.push(`# WarmupOrder: [${report.protocol.warmupOrder.join('>')}] | RepetitionOrders: ${escapeCSV(repOrdersStr)}`);

  // Table header
  const headers = [
    'ConfigId',
    'ConfigName',
    'Algorithm',
    'Personality',
    'MaxDepth',
    'TimeLimitMs',
    'MoveOrdering',
    'TranspositionTable',
    'RepresentativeRun',
    'RepresentativeRunType',
    'SelectedColumn',
    'Score',
    'NodesExplored',
    'NodesPruned',
    'DepthReached',
    'TTHits',
    'MedianTimeMs',
    'MinTimeMs',
    'MaxTimeMs',
    'IndividualRunsMs',
    'TopCandidates',
  ];
  lines.push(headers.join(','));

  // Data rows
  for (const row of report.results) {
    const config = row.config;
    const topCandidatesStr =
      row.topMoves.length > 0
        ? row.topMoves.map((m) => `col=${m.column}:score=${m.score}`).join(';')
        : 'N/A';

    const individualRunsStr = row.individualRunsMs.join(';');

    const cells = [
      escapeCSV(row.configId),
      escapeCSV(row.configName),
      escapeCSV(config.algorithm),
      escapeCSV(config.personality ?? 'balanced'),
      escapeCSV(config.maxDepth),
      escapeCSV(config.timeLimitMs ?? 'N/A'),
      escapeCSV(config.moveOrdering),
      escapeCSV(config.useTranspositionTable ?? false),
      escapeCSV(row.representativeRunRepetition),
      escapeCSV(row.representativeRunType),
      escapeCSV(row.selectedColumn),
      escapeCSV(row.evaluationScore),
      escapeCSV(row.nodesExplored),
      escapeCSV(row.nodesPruned !== null ? row.nodesPruned : 'N/A'),
      escapeCSV(row.depthReached !== null ? row.depthReached : 'N/A'),
      escapeCSV(row.transpositionHits !== null ? row.transpositionHits : 'N/A'),
      escapeCSV(row.medianTimeMs),
      escapeCSV(row.minTimeMs),
      escapeCSV(row.maxTimeMs),
      escapeCSV(individualRunsStr),
      escapeCSV(topCandidatesStr),
    ];
    lines.push(cells.join(','));
  }

  return lines.join('\n');
}

/**
 * Formats an AI Battle match report as CSV detailing the move history.
 */
export function formatBattleCSV(report: AIBattleMatchReport): string {
  const lines: string[] = [];

  lines.push(`# Connect Four AI Battle Match Report`);
  lines.push(`# Exported At: ${report.exportedAt}`);
  lines.push(`# Player 1 (Red): ${escapeCSV(report.match.player1Config.algorithm)} (depth=${report.match.player1Config.maxDepth})`);
  lines.push(`# Player 2 (Yellow): ${escapeCSV(report.match.player2Config.algorithm)} (depth=${report.match.player2Config.maxDepth})`);
  lines.push(`# Outcome: ${escapeCSV(report.match.winner === 'draw' ? 'Draw' : report.match.winner ? `Player ${report.match.winner} Won` : 'Incomplete')}`);
  lines.push(`# Total Moves: ${report.match.moveCount}`);

  const headers = ['MoveNumber', 'Player', 'Column', 'TimeMs', 'NodesExplored', 'DepthReached'];
  lines.push(headers.join(','));

  for (const move of report.match.moveHistory) {
    lines.push(
      [
        escapeCSV(move.moveNumber),
        escapeCSV(move.player),
        escapeCSV(move.col),
        escapeCSV(move.timeMs),
        escapeCSV(move.nodesExplored),
        escapeCSV(move.depthReached !== null ? move.depthReached : 'N/A'),
      ].join(',')
    );
  }

  return lines.join('\n');
}

/**
 * Triggers a client-side file download of text/data content.
 * Safe to call in test/SSR environments without crashing.
 */
export function downloadBlob(
  content: string,
  filename: string,
  mimeType = 'text/plain;charset=utf-8'
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';

  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 100);
}
