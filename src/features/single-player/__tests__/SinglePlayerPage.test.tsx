import { StrictMode } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { AIService } from '../../../ai/ai-service';
import { AICancelledError, type AIResult } from '../../../types/ai';
import { LocalGamePage } from '../../local-game/LocalGamePage';
import { SinglePlayerPage } from '../SinglePlayerPage';

function createSampleResult(column: number, label = 'Alpha-Beta'): AIResult {
  return {
    column,
    score: 18,
    stats: {
      nodesExplored: 420,
      nodesPruned: 110,
      depthReached: 4,
      executionTimeMs: 12.4,
      evaluationScore: 18,
      moveScores: { 3: 18, 2: 12, 4: 10 },
      topMoves: [
        { column: 3, score: 18, rank: 1 },
        { column: 2, score: 12, rank: 2 },
        { column: 4, score: 10, rank: 3 },
      ],
    },
    explanation: `${label} selected column ${column + 1} with score 18.`,
  };
}

interface DeferredRequest {
  resolve: (result: AIResult) => void;
  reject: (err: Error) => void;
  configAlgorithm: string;
}

function createMockAIService() {
  const pending: DeferredRequest[] = [];
  const cancelAll = vi.fn(() => {
    while (pending.length > 0) {
      const req = pending.shift()!;
      req.reject(new AICancelledError());
    }
  });
  const terminate = vi.fn(() => cancelAll());
  const requestMove = vi.fn(
    (_board: unknown, _player: unknown, config: { algorithm: string }) =>
      new Promise<AIResult>((resolve, reject) => {
        pending.push({ resolve, reject, configAlgorithm: config.algorithm });
      })
  );

  return {
    service: { requestMove, cancelAll, terminate } as unknown as AIService,
    pending,
    requestMove,
    cancelAll,
  };
}

function renderSinglePlayer(withStrictMode = false, minThinkingMs = 0) {
  const moveMock = createMockAIService();
  const hintMock = createMockAIService();

  const content = (
    <MemoryRouter>
      <SinglePlayerPage
        services={{
          moveService: moveMock.service,
          hintService: hintMock.service,
          minThinkingMs,
        }}
      />
    </MemoryRouter>
  );

  const view = render(withStrictMode ? <StrictMode>{content}</StrictMode> : content);
  return { view, moveMock, hintMock };
}

describe('SinglePlayerPage', () => {
  it('renders difficulty options, board, and AI Decision Inspector with toggle', () => {
    renderSinglePlayer();
    expect(screen.getByRole('radio', { name: 'Easy' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Medium' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Hard' })).toBeInTheDocument();
    expect(screen.getByRole('grid', { name: /connect four board/i })).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: /ai analysis panel/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /hide ai panel/i }));
    expect(screen.queryByRole('complementary', { name: /ai analysis panel/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /show ai panel/i }));
    expect(screen.getByRole('complementary', { name: /ai analysis panel/i })).toBeInTheDocument();
  });

  it('dispatches all three difficulty configurations (Easy, Medium, Hard)', async () => {
    const { moveMock } = renderSinglePlayer();

    // Easy
    fireEvent.click(screen.getByRole('radio', { name: 'Easy' }));
    fireEvent.click(screen.getByRole('button', { name: /drop piece in column 4/i }));
    expect(moveMock.pending[0].configAlgorithm).toBe('greedy');
    await act(async () => {
      moveMock.pending.shift()!.resolve(createSampleResult(2, 'Greedy'));
    });

    // Medium
    fireEvent.click(screen.getByRole('radio', { name: 'Medium' }));
    fireEvent.click(screen.getByRole('button', { name: /drop piece in column 4/i }));
    expect(moveMock.pending[0].configAlgorithm).toBe('alpha-beta');
    await act(async () => {
      moveMock.pending.shift()!.resolve(createSampleResult(2, 'Alpha-Beta'));
    });

    // Hard
    fireEvent.click(screen.getByRole('radio', { name: 'Hard' }));
    fireEvent.click(screen.getByRole('button', { name: /drop piece in column 4/i }));
    expect(moveMock.pending[0].configAlgorithm).toBe('iterative-deepening');
  });

  it('locks human input while AI is thinking, applies AI move, and displays real stats', async () => {
    const { moveMock } = renderSinglePlayer();

    fireEvent.click(screen.getByRole('button', { name: /drop piece in column 4/i }));
    expect(screen.getByText(/move 1 \/ 42/i)).toBeInTheDocument();
    expect(moveMock.requestMove).toHaveBeenCalledTimes(1);

    const col1Btn = screen.getByRole('button', { name: /drop piece in column 1/i });
    expect(col1Btn).toBeDisabled();
    expect(screen.getAllByText(/thinking\.\.\./i).length).toBeGreaterThanOrEqual(1);

    await act(async () => {
      moveMock.pending.shift()!.resolve(createSampleResult(2));
    });

    expect(screen.getByText(/move 2 \/ 42/i)).toBeInTheDocument();
    expect(screen.getByText('420')).toBeInTheDocument();
    expect(screen.getByText('110')).toBeInTheDocument();
    expect(screen.getByText(/#1 • Column 4/i)).toBeInTheDocument();
  });

  it('requests a hint via Space key and isolated hintService without auto-playing, discarding stale hints', async () => {
    const { moveMock, hintMock } = renderSinglePlayer();

    expect(screen.getByText(/for AI Hint/i)).toBeInTheDocument();

    fireEvent.keyDown(window, { key: ' ' });
    expect(hintMock.requestMove).toHaveBeenCalledTimes(1);
    expect(moveMock.requestMove).not.toHaveBeenCalled();

    const firstHint = hintMock.pending.shift()!;
    // Human plays before hint resolves -> hint becomes stale
    fireEvent.click(screen.getByRole('button', { name: /drop piece in column 4/i }));
    expect(moveMock.requestMove).toHaveBeenCalledTimes(1);

    await act(async () => {
      firstHint.resolve(createSampleResult(3, 'Stale Hint'));
    });
    expect(screen.queryByText(/suggested move:/i)).not.toBeInTheDocument();

    // Complete AI turn, then request a fresh hint via Space key and let it resolve
    await act(async () => {
      moveMock.pending.shift()!.resolve(createSampleResult(2));
    });
    fireEvent.keyDown(window, { key: ' ' });
    await act(async () => {
      hintMock.pending.shift()!.resolve(createSampleResult(3, 'Fresh Hint'));
    });
    expect(screen.getByText(/suggested move: column 4/i)).toBeInTheDocument();
    expect(screen.getByText(/move 2 \/ 42/i)).toBeInTheDocument();
  });

  it('prevents duplicate concurrent AI requests under React StrictMode and re-renders', async () => {
    const { moveMock } = renderSinglePlayer(true);

    fireEvent.click(screen.getByRole('button', { name: /drop piece in column 4/i }));

    // StrictMode mounts/cleans/remounts, so only 1 active pending request remains
    expect(moveMock.pending).toHaveLength(1);

    await act(async () => {
      moveMock.pending.shift()!.resolve(createSampleResult(2));
    });
    expect(screen.getByText(/move 2 \/ 42/i)).toBeInTheDocument();
  });

  it('recovers from worker failure: clears thinking, preserves board, and supports Retry AI Move', async () => {
    const { moveMock } = renderSinglePlayer();

    fireEvent.click(screen.getByRole('button', { name: /drop piece in column 4/i }));
    expect(screen.getByText(/move 1 \/ 42/i)).toBeInTheDocument();

    // Simulate worker failure
    await act(async () => {
      moveMock.pending.shift()!.reject(new Error('Worker crashed'));
    });

    // Thinking cleared, board preserved at Move 1, error + Retry button shown
    expect(screen.queryByText(/thinking\.\.\./i)).not.toBeInTheDocument();
    expect(screen.getByText(/move 1 \/ 42/i)).toBeInTheDocument();
    expect(screen.getAllByText(/worker crashed/i).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('button', { name: /retry ai move/i }));
    await waitFor(() => {
      expect(moveMock.requestMove).toHaveBeenCalledTimes(2);
    });

    await act(async () => {
      moveMock.pending.shift()!.resolve(createSampleResult(2));
    });
    expect(screen.getByText(/move 2 \/ 42/i)).toBeInTheDocument();
  });

  it('cancels old request and re-requests when difficulty changes mid-thinking', async () => {
    const { moveMock } = renderSinglePlayer();

    fireEvent.click(screen.getByRole('button', { name: /drop piece in column 4/i }));
    expect(moveMock.requestMove).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('radio', { name: 'Hard' }));

    expect(moveMock.cancelAll).toHaveBeenCalled();
    await waitFor(() => {
      expect(moveMock.requestMove).toHaveBeenCalledTimes(2);
    });
    expect(moveMock.pending[0].configAlgorithm).toBe('iterative-deepening');

    await act(async () => {
      moveMock.pending.shift()!.resolve(createSampleResult(3, 'Hard'));
    });
    expect(screen.getByText(/move 2 \/ 42/i)).toBeInTheDocument();
  });

  it('cancels pending AI request on Restart and ignores stale resolved values', async () => {
    const { moveMock } = renderSinglePlayer();

    fireEvent.click(screen.getByRole('button', { name: /drop piece in column 4/i }));
    const staleRequest = moveMock.pending[0];

    fireEvent.click(screen.getByRole('button', { name: /restart/i }));
    expect(moveMock.cancelAll).toHaveBeenCalled();
    expect(screen.getByText(/move 0 \/ 42/i)).toBeInTheDocument();

    await act(async () => {
      staleRequest.resolve(createSampleResult(0));
    });
    expect(screen.getByText(/move 0 \/ 42/i)).toBeInTheDocument();
  });

  it('alternates starting player on Rematch so AI automatically moves first and blocks game-over moves', async () => {
    const { moveMock } = renderSinglePlayer();

    for (const humanCol of [1, 2, 3]) {
      fireEvent.click(
        screen.getByRole('button', { name: new RegExp(`drop piece in column ${humanCol}`, 'i') })
      );
      await act(async () => {
        moveMock.pending.shift()!.resolve(createSampleResult(6));
      });
    }
    fireEvent.click(screen.getByRole('button', { name: /drop piece in column 4/i }));
    expect(screen.getByText(/you wins!/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /drop piece in column 5/i })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /rematch \(alternate first\)/i }));
    await waitFor(() => {
      expect(moveMock.requestMove).toHaveBeenCalledTimes(4);
    });
  });

  it('keeps Player vs AI state completely isolated from Local PvP', () => {
    const { view: pvaiView } = renderSinglePlayer();
    fireEvent.click(screen.getByRole('button', { name: /drop piece in column 4/i }));
    expect(screen.getByText(/move 1 \/ 42/i)).toBeInTheDocument();
    pvaiView.unmount();

    render(
      <MemoryRouter>
        <LocalGamePage />
      </MemoryRouter>
    );
    expect(screen.getByText(/move 0 \/ 42/i)).toBeInTheDocument();
  });

  it('applies minimum thinking delay before placing fast AI moves and cancels cleanly on Restart', async () => {
    const { moveMock } = renderSinglePlayer(false, 80);

    fireEvent.click(screen.getByRole('button', { name: /drop piece in column 4/i }));
    await act(async () => {
      moveMock.pending.shift()!.resolve(createSampleResult(2));
    });

    // Immediately after worker resolves, move is still held until minThinkingMs elapses
    expect(screen.getByText(/move 1 \/ 42/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/move 2 \/ 42/i)).toBeInTheDocument();
    });

    // If restarted during the delay window, the delayed move is cancelled
    fireEvent.click(screen.getByRole('button', { name: /drop piece in column 4/i }));
    await act(async () => {
      moveMock.pending.shift()!.resolve(createSampleResult(1));
    });
    fireEvent.click(screen.getByRole('button', { name: /restart/i }));
    expect(screen.getByText(/move 0 \/ 42/i)).toBeInTheDocument();

    await new Promise((r) => setTimeout(r, 100));
    expect(screen.getByText(/move 0 \/ 42/i)).toBeInTheDocument();
  });
});
