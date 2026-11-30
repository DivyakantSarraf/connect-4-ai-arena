import { lazy, Suspense } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { AIService } from '../../../ai/ai-service';
import { Navbar } from '../../../components/layout/Navbar';
import * as exportReport from '../../../lib/export-report';
import { AICancelledError, type AIConfig, type AIResult } from '../../../types/ai';
import { HomePage } from '../../home/HomePage';
import { LaboratoryPage } from '../LaboratoryPage';

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

function createMockResult(config: AIConfig, seq: number): AIResult {
  const col = seq % 7;
  const score = seq * 10;
  return {
    column: col,
    score,
    stats: {
      nodesExplored: seq * 100,
      nodesPruned: config.algorithm === 'alpha-beta' ? seq * 25 : 0,
      depthReached: config.maxDepth,
      executionTimeMs: seq * 5.5,
      evaluationScore: score,
      moveScores: { [col]: score },
      topMoves: [{ column: col, score, rank: 1 }],
      transpositionHits: config.useTranspositionTable ? 0 : undefined,
    },
    explanation: `Move col ${col + 1}`,
  };
}

describe('LaboratoryPage Integration, Exports & Lazy Navigation', () => {
  it('renders position setup, config list, repetition selector (default 3), and empty state', () => {
    render(
      <MemoryRouter>
        <LaboratoryPage />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /ai laboratory/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/benchmark preset/i)).toBeInTheDocument();
    expect(screen.getByText(/AI Configurations \(3 \/ 4\)/i)).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '3' })).toBeChecked();
    expect(screen.getByRole('button', { name: /run benchmark/i })).toBeEnabled();
    expect(screen.getByText(/No benchmark results yet/i)).toBeInTheDocument();
  });

  it('executes benchmark with progress, renders table/candidates/charts, and exports JSON & CSV', async () => {
    let seq = 0;
    const mockService = {
      requestMove: vi.fn(async (_board: unknown, _player: unknown, config: AIConfig) => {
        seq += 1;
        return createMockResult(config, seq);
      }),
      cancelAll: vi.fn(),
      terminate: vi.fn(),
    } as unknown as AIService;

    const downloadSpy = vi.spyOn(exportReport, 'downloadBlob').mockImplementation(() => {});

    render(
      <MemoryRouter>
        <LaboratoryPage services={{ aiService: mockService }} />
      </MemoryRouter>
    );

    // Change repetition to 1 (3 warmup + 3*1 measured = 6 calls)
    fireEvent.click(screen.getByRole('radio', { name: '1' }));
    expect(screen.getByRole('radio', { name: '1' })).toBeChecked();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /run benchmark/i }));
    });

    await waitFor(() => {
      expect(screen.getByText(/Experiment Completed/i)).toBeInTheDocument();
    });

    expect(mockService.requestMove).toHaveBeenCalledTimes(6);
    expect(screen.getByRole('heading', { name: /Benchmark Comparison Table/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Traceable Candidate Move Analysis/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Performance Visualizations/i })).toBeInTheDocument();

    // Verify JSON export
    fireEvent.click(screen.getByRole('button', { name: /export json/i }));
    expect(downloadSpy).toHaveBeenCalledTimes(1);
    const [jsonContent, jsonName] = downloadSpy.mock.calls[0];
    expect(jsonName).toMatch(/connect4-ai-lab-.*\.json$/);
    const parsed = JSON.parse(jsonContent);
    expect(parsed.protocol.warmupOrder).toEqual(['C1', 'C2', 'C3']);
    expect(parsed.protocol.repetitionOrders).toEqual([{ repetition: 1, order: ['C1', 'C2', 'C3'] }]);
    expect(parsed.results[0].individualRuns).toHaveLength(1);
    expect(parsed.results[0].nodesPruned).toBeNull(); // C1 is Greedy -> null

    // Verify CSV export
    fireEvent.click(screen.getByRole('button', { name: /export csv/i }));
    expect(downloadSpy).toHaveBeenCalledTimes(2);
    const [csvContent, csvName] = downloadSpy.mock.calls[1];
    expect(csvName).toMatch(/connect4-ai-lab-.*\.csv$/);
    expect(csvContent).toContain('# WarmupOrder: [C1>C2>C3]');
    expect(csvContent).toContain('N/A');

    downloadSpy.mockRestore();
  });

  it('shows live progress during execution and cancels cleanly when Cancel Benchmark is clicked', async () => {
    let rejectPending: ((err: Error) => void) | null = null;
    const cancelAll = vi.fn(() => {
      if (rejectPending) {
        rejectPending(new AICancelledError());
        rejectPending = null;
      }
    });

    const mockService = {
      requestMove: vi.fn(
        () =>
          new Promise<AIResult>((_resolve, reject) => {
            rejectPending = reject;
          })
      ),
      cancelAll,
      terminate: vi.fn(),
    } as unknown as AIService;

    render(
      <MemoryRouter>
        <LaboratoryPage services={{ aiService: mockService }} />
      </MemoryRouter>
    );

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /run benchmark/i }));
    });

    // Live warmup progress indicator & Cancel button
    expect(screen.getByRole('status')).toHaveTextContent(/Warm-up Run \(Excluded\) • Config C1/i);
    const cancelBtn = screen.getByRole('button', { name: /cancel benchmark/i });
    expect(cancelBtn).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(cancelBtn);
    });

    expect(cancelAll).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /run benchmark/i })).toBeEnabled();
    expect(screen.getByText(/No benchmark results yet/i)).toBeInTheDocument();
  });

  it('displays error banner on worker failure and supports Retry Benchmark', async () => {
    let shouldFail = true;
    const mockService = {
      requestMove: vi.fn(async (_board: unknown, _player: unknown, config: AIConfig) => {
        if (shouldFail) {
          throw new Error('Worker crashed unexpectedly');
        }
        return createMockResult(config, 1);
      }),
      cancelAll: vi.fn(),
      terminate: vi.fn(),
    } as unknown as AIService;

    render(
      <MemoryRouter>
        <LaboratoryPage services={{ aiService: mockService }} />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('radio', { name: '1' }));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /run benchmark/i }));
    });

    expect(screen.getByRole('alert')).toHaveTextContent(/Worker crashed unexpectedly/i);
    const retryBtn = screen.getByRole('button', { name: /retry benchmark/i });

    shouldFail = false;
    await act(async () => {
      fireEvent.click(retryBtn);
    });

    await waitFor(() => {
      expect(screen.getByText(/Experiment Completed/i)).toBeInTheDocument();
    });
  });

  it('navigates to lazy-loaded /lab route from Navbar and HomePage', async () => {
    const LazyLab = lazy(() => import('../LaboratoryPage'));

    render(
      <MemoryRouter initialEntries={['/']}>
        <Navbar />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route
            path="/lab"
            element={
              <Suspense fallback={<div>Loading AI Laboratory…</div>}>
                <LazyLab />
              </Suspense>
            }
          />
        </Routes>
      </MemoryRouter>
    );

    // HomePage promotes AI Laboratory to an active link
    const homeLabLink = screen.getByRole('link', { name: /ai laboratory/i });
    expect(homeLabLink).toHaveAttribute('href', '/lab');

    // Navbar has AI Lab link
    const navLabLink = screen.getByRole('link', { name: /ai lab$/i });
    expect(navLabLink).toHaveAttribute('href', '/lab');

    fireEvent.click(navLabLink);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /ai laboratory/i })).toBeInTheDocument();
    });
  });
});
