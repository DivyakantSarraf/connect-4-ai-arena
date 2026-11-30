import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';
import { createAIConfig } from '../../../ai/config';
import type { LaboratoryExperimentReport } from '../../../lib/export-report';
import { CandidateMovesPanel } from '../components/CandidateMovesPanel';
import { ComparisonCharts } from '../components/ComparisonCharts';
import { ComparisonTable } from '../components/ComparisonTable';

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

function buildSampleReport(evenRepetitions = false): LaboratoryExperimentReport {
  const randomCfg = createAIConfig({ algorithm: 'random', maxDepth: 1 });
  const abCfg = createAIConfig({
    algorithm: 'alpha-beta',
    maxDepth: 4,
    moveOrdering: true,
    useTranspositionTable: true,
  });

  const repType = evenRepetitions ? 'upper-middle' : 'exact-median';
  const repCount = evenRepetitions ? 10 : 3;

  return {
    exportedAt: '2026-11-26T22:00:00.000Z',
    environment: { userAgent: 'Vitest', platform: 'Win32', hardwareConcurrency: 8 },
    position: { id: 'B02', name: 'Early center exchange', moves: [3, 3, 2, 4], sideToMove: 1 },
    protocol: {
      warmupRuns: 1,
      repetitions: repCount,
      executionOrder: 'rotated',
      warmupOrder: ['C1', 'C2'],
      repetitionOrders: [
        { repetition: 1, order: ['C1', 'C2'] },
        { repetition: 2, order: ['C2', 'C1'] },
      ],
    },
    results: [
      {
        configId: 'C1',
        configName: 'Random Baseline',
        config: randomCfg,
        representativeRunRepetition: 2,
        representativeRunType: repType,
        selectedColumn: 0,
        evaluationScore: 0,
        nodesExplored: 1,
        nodesPruned: null,
        depthReached: null,
        transpositionHits: null,
        individualRuns: [
          {
            repetition: 1,
            executionTimeMs: 0.2,
            nodesExplored: 1,
            nodesPruned: null,
            depthReached: null,
            transpositionHits: null,
            evaluationScore: 0,
            selectedColumn: 1,
            topMoves: [],
          },
          {
            repetition: 2,
            executionTimeMs: 0.3,
            nodesExplored: 1,
            nodesPruned: null,
            depthReached: null,
            transpositionHits: null,
            evaluationScore: 0,
            selectedColumn: 0,
            topMoves: [],
          },
        ],
        individualRunsMs: [0.2, 0.3],
        medianTimeMs: evenRepetitions ? 0.25 : 0.3,
        minTimeMs: 0.2,
        maxTimeMs: 0.3,
        topMoves: [],
      },
      {
        configId: 'C2',
        configName: 'Alpha-Beta + TT',
        config: abCfg,
        representativeRunRepetition: 1,
        representativeRunType: repType,
        selectedColumn: 3,
        evaluationScore: 42,
        nodesExplored: 850,
        nodesPruned: 0, // genuine 0 pruned branches!
        depthReached: 4,
        transpositionHits: 0, // genuine 0 TT hits!
        individualRuns: [
          {
            repetition: 1,
            executionTimeMs: 14.5,
            nodesExplored: 850,
            nodesPruned: 0,
            depthReached: 4,
            transpositionHits: 0,
            evaluationScore: 42,
            selectedColumn: 3,
            topMoves: [
              { column: 3, score: 42, rank: 1 },
              { column: 2, score: 18, rank: 2 },
            ],
          },
          {
            repetition: 2,
            executionTimeMs: 18.0,
            nodesExplored: 900,
            nodesPruned: 120,
            depthReached: 4,
            transpositionHits: 15,
            evaluationScore: 30,
            selectedColumn: 4,
            topMoves: [
              { column: 4, score: 30, rank: 1 },
              { column: 3, score: 25, rank: 2 },
            ],
          },
        ],
        individualRunsMs: [14.5, 18.0],
        medianTimeMs: evenRepetitions ? 16.25 : 14.5,
        minTimeMs: 14.5,
        maxTimeMs: 18.0,
        topMoves: [
          { column: 3, score: 42, rank: 1 },
          { column: 2, score: 18, rank: 2 },
        ],
      },
    ],
  };
}

describe('AI Laboratory Sub-step 3: ComparisonTable, CandidateMovesPanel & ComparisonCharts', () => {
  it('renders aggregate comparison metrics, distinguishes N/A from genuine 0, and expands individual runs', () => {
    const report = buildSampleReport(false);
    render(<ComparisonTable report={report} />);

    expect(screen.getByText('Random Baseline')).toBeInTheDocument();
    expect(screen.getByText('Alpha-Beta + TT')).toBeInTheDocument();
    expect(screen.getByText('0.30 ms')).toBeInTheDocument();
    expect(screen.getByText('14.50 ms')).toBeInTheDocument();
    expect(screen.getByText('Col 4')).toBeInTheDocument();

    // Odd repetitions -> Exact median
    expect(screen.getAllByText('Exact median').length).toBeGreaterThan(0);

    // Random row has N/A for pruning/depth/TT; Alpha-Beta row has genuine 0s
    expect(screen.getAllByText('N/A').length).toBeGreaterThanOrEqual(3);
    const c2Row = screen.getByText('Alpha-Beta + TT').closest('tr')!;
    expect(within(c2Row).getAllByText('0').length).toBe(2); // nodesPruned=0 and transpositionHits=0

    // Expand individual runs for C2
    fireEvent.click(screen.getByRole('button', { name: /show individual runs for C2/i }));
    expect(screen.getByText(/Individual Measured Runs — C2/i)).toBeInTheDocument();
    expect(screen.getByText('18.00 ms')).toBeInTheDocument();
    expect(screen.getByText('120')).toBeInTheDocument();
  });

  it('labels upper-middle representative run clearly when repetitions are even (e.g. 10)', () => {
    const report = buildSampleReport(true);
    render(<ComparisonTable report={report} />);

    expect(screen.getAllByText('Upper-middle').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Note on even repetitions \(10\)/i)).toBeInTheDocument();
    expect(screen.getByText(/representative upper-middle run/i)).toBeInTheDocument();
  });

  it('displays traceable candidate moves per config and run, including empty state', () => {
    const report = buildSampleReport(false);
    render(<CandidateMovesPanel results={report.results} />);

    // Default C1 (Random) has empty topMoves -> empty state
    expect(screen.getByText(/Source: Run #2/i)).toBeInTheDocument();
    expect(
      screen.getByText(/No candidate move data available for C1 Run #2/i)
    ).toBeInTheDocument();

    // Switch to C2 -> shows Run #1 (Exact Median Run) candidates
    fireEvent.change(screen.getByLabelText(/select configuration/i), {
      target: { value: 'C2' },
    });
    expect(screen.getByText(/Source: Run #1/i)).toBeInTheDocument();
    expect(screen.getByText('Exact Median Run')).toBeInTheDocument();
    expect(screen.getAllByText('Column 4').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Selected')).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();

    // Switch to Run #2 -> updates candidates to Run #2's exact data (Column 5, score 30)
    fireEvent.change(screen.getByLabelText(/select measured run/i), {
      target: { value: '2' },
    });
    expect(screen.getByText(/Source: Run #2/i)).toBeInTheDocument();
    expect(screen.getByText('Individual Measured Run')).toBeInTheDocument();
    expect(screen.getAllByText('Column 5').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('30')).toBeInTheDocument();
  });

  it('renders Recharts comparison charts and excludes N/A pruning configs without plotting them as zero', () => {
    const report = buildSampleReport(false);
    render(<ComparisonCharts results={report.results} />);

    expect(screen.getByTestId('chart-median-time')).toBeInTheDocument();
    expect(screen.getByTestId('chart-nodes-explored')).toBeInTheDocument();
    expect(screen.getByTestId('chart-explored-vs-pruned')).toBeInTheDocument();

    // C1 (Random) has nodesPruned === null -> explicitly noted as excluded (N/A)
    expect(screen.getByText(/Excluded \(Pruning N\/A\): C1/i)).toBeInTheDocument();
  });

  it('shows non-applicable empty state for pruning chart when no config supports pruning', () => {
    const report = buildSampleReport(false);
    const nonPruningOnly = [report.results[0]];
    render(<ComparisonCharts results={nonPruningOnly} />);

    expect(
      screen.getByText(/Pruning comparison is not applicable/i)
    ).toBeInTheDocument();
    expect(screen.queryByTestId('chart-explored-vs-pruned')).not.toBeInTheDocument();
  });
});
