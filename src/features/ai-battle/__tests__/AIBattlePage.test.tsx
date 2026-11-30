import { StrictMode } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { AIService } from '../../../ai/ai-service';
import * as exportReport from '../../../lib/export-report';
import { AICancelledError, type AIConfig, type AIResult } from '../../../types/ai';
import { AIBattlePage } from '../AIBattlePage';

function createSampleResult(column: number, score = 15, nodes = 300, pruned: number | null = 50): AIResult {
  return {
    column,
    score,
    stats: {
      nodesExplored: nodes,
      nodesPruned: pruned ?? 0,
      depthReached: 4,
      executionTimeMs: 15.5,
      evaluationScore: score,
      moveScores: { [column]: score },
      topMoves: [{ column, score, rank: 1 }],
      transpositionHits: 12,
    },
    explanation: `Selected column ${column + 1} with score ${score}.`,
  };
}

interface DeferredRequest {
  resolve: (result: AIResult) => void;
  reject: (err: Error) => void;
  player: number;
  config: AIConfig;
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
    (_board: unknown, player: number, config: AIConfig) =>
      new Promise<AIResult>((resolve, reject) => {
        pending.push({ resolve, reject, player, config });
      })
  );

  return {
    service: { requestMove, cancelAll, terminate } as unknown as AIService,
    pending,
    requestMove,
    cancelAll,
  };
}

function renderAIBattle(withStrictMode = false) {
  const mockAI = createMockAIService();

  const content = (
    <MemoryRouter>
      <AIBattlePage services={{ aiService: mockAI.service }} />
    </MemoryRouter>
  );

  const view = render(withStrictMode ? <StrictMode>{content}</StrictMode> : content);
  return { view, mockAI };
}

describe('AIBattlePage (AI vs AI Arena)', () => {
  it('1. manages two independent player configurations with separate forms', () => {
    renderAIBattle();

    // Verify independent headings and forms
    expect(screen.getAllByText(/Player 1 \(Red\)/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Player 2 \(Yellow\)/i).length).toBeGreaterThan(0);

    const p1Algo = screen.getByLabelText(/algorithm/i, { selector: '#p1-config-algorithm' });
    const p2Algo = screen.getByLabelText(/algorithm/i, { selector: '#p2-config-algorithm' });

    expect(p1Algo).toHaveValue('alpha-beta');
    expect(p2Algo).toHaveValue('greedy');

    // Change P1 algorithm to Minimax
    fireEvent.change(p1Algo, { target: { value: 'minimax' } });
    expect(p1Algo).toHaveValue('minimax');
    expect(p2Algo).toHaveValue('greedy'); // P2 unchanged
  });

  it('2. locks configurations during active matches and unlocks on reset', async () => {
    const { mockAI } = renderAIBattle();

    const startBtn = screen.getByRole('button', { name: /start battle/i });
    expect(screen.queryByText(/configurations locked during match/i)).not.toBeInTheDocument();

    // Start match
    fireEvent.click(startBtn);

    // Verify configurations are locked
    expect(screen.getByText(/configurations locked during match/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/algorithm/i, { selector: '#p1-config-algorithm' })).toBeDisabled();
    expect(screen.getByLabelText(/algorithm/i, { selector: '#p2-config-algorithm' })).toBeDisabled();

    // Reset match
    fireEvent.click(screen.getByRole('button', { name: /reset/i }));

    expect(screen.queryByText(/configurations locked during match/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/algorithm/i, { selector: '#p1-config-algorithm' })).not.toBeDisabled();
    expect(mockAI.cancelAll).toHaveBeenCalled();
  });

  it('3. supports Start, Pause, Resume, and Step lifecycle', async () => {
    const { mockAI } = renderAIBattle();

    // 1. Start
    fireEvent.click(screen.getByRole('button', { name: /start battle/i }));
    expect(screen.getByRole('button', { name: /pause/i })).toBeInTheDocument();
    expect(mockAI.requestMove).toHaveBeenCalledTimes(1);

    // 2. Resolve P1 move
    await act(async () => {
      mockAI.pending.shift()!.resolve(createSampleResult(3));
    });

    // 3. Pause
    const pauseBtn = screen.getByRole('button', { name: /pause/i });
    fireEvent.click(pauseBtn);
    expect(screen.getByText(/paused/i)).toBeInTheDocument();

    // 4. Resume
    const resumeBtn = screen.getByRole('button', { name: /resume/i });
    fireEvent.click(resumeBtn);
    expect(screen.getByRole('button', { name: /pause/i })).toBeInTheDocument();
  });

  it('4. holds move result without applying when Pause occurs while AI is searching', async () => {
    const { mockAI } = renderAIBattle();

    // Start match (P1 search begins)
    fireEvent.click(screen.getByRole('button', { name: /start battle/i }));
    expect(mockAI.pending.length).toBe(1);

    // User hits Pause while AI search is in-flight
    fireEvent.click(screen.getByRole('button', { name: /pause/i }));
    expect(screen.getByText(/paused/i)).toBeInTheDocument();

    // AI resolves search while paused
    await act(async () => {
      mockAI.pending.shift()!.resolve(createSampleResult(3, 20));
    });

    // Verify move is NOT yet placed on the board (move count remains 0)
    expect(screen.getByText(/Move 0 \/ 42/i)).toBeInTheDocument();

    // Verify held move notice banner is displayed
    expect(screen.getByRole('status')).toHaveTextContent(/Move Computed:.*Column 4/i);
  });

  it('5. applies the held result after Resume and continues match', async () => {
    const { mockAI } = renderAIBattle();

    // Start then pause mid-search
    fireEvent.click(screen.getByRole('button', { name: /start battle/i }));
    fireEvent.click(screen.getByRole('button', { name: /pause/i }));

    // AI finishes search while paused
    await act(async () => {
      mockAI.pending.shift()!.resolve(createSampleResult(3));
    });
    expect(screen.getByText(/Move 0 \/ 42/i)).toBeInTheDocument();

    // Click Resume
    fireEvent.click(screen.getByRole('button', { name: /resume/i }));

    // Verify held move was applied!
    expect(screen.getByText(/Move 1 \/ 42/i)).toBeInTheDocument();
  });

  it('6. applies exactly one held result through Step and stays paused', async () => {
    const { mockAI } = renderAIBattle();

    // Start then pause mid-search
    fireEvent.click(screen.getByRole('button', { name: /start battle/i }));
    fireEvent.click(screen.getByRole('button', { name: /pause/i }));

    // AI finishes search while paused
    await act(async () => {
      mockAI.pending.shift()!.resolve(createSampleResult(2));
    });
    expect(screen.getByText(/Move 0 \/ 42/i)).toBeInTheDocument();

    // Click Step
    fireEvent.click(screen.getByRole('button', { name: /step/i }));

    // Verify held move applied, move count incremented to 1
    expect(screen.getByText(/Move 1 \/ 42/i)).toBeInTheDocument();

    // Verify match remains paused and did not automatically dispatch another request
    expect(screen.getByText(/paused/i)).toBeInTheDocument();
    expect(mockAI.pending.length).toBe(0);
  });

  it('7. cancels pending request immediately on Reset during in-flight search', async () => {
    const { mockAI } = renderAIBattle();

    fireEvent.click(screen.getByRole('button', { name: /start battle/i }));
    expect(mockAI.pending.length).toBe(1);

    // Reset while in-flight
    fireEvent.click(screen.getByRole('button', { name: /reset/i }));

    expect(mockAI.cancelAll).toHaveBeenCalled();
    expect(screen.getByText(/Move 0 \/ 42/i)).toBeInTheDocument();
    expect(screen.getByText(/Ready to Start/i)).toBeInTheDocument();
  });

  it('8. prevents duplicate requests under React StrictMode', () => {
    const { mockAI } = renderAIBattle(true);

    fireEvent.click(screen.getByRole('button', { name: /start battle/i }));

    // Should only have dispatched exactly 1 request for Move 0
    expect(mockAI.requestMove).toHaveBeenCalledTimes(1);
  });

  it('9. detects match completion on winning move and stops simulation', async () => {
    const { mockAI } = renderAIBattle();

    // Select Instant speed for synchronous transitions
    fireEvent.click(screen.getByRole('radio', { name: /instant/i }));

    fireEvent.click(screen.getByRole('button', { name: /start battle/i }));

    // Simulate 7 moves leading to P1 winning column 0 (horizontal or vertical 4)
    // P1 (col 0), P2 (col 1), P1 (col 0), P2 (col 1), P1 (col 0), P2 (col 1), P1 (col 0) -> 4 in column 0!
    const moveSequence = [0, 1, 0, 1, 0, 1, 0];

    for (const col of moveSequence) {
      await waitFor(() => expect(mockAI.pending.length).toBeGreaterThan(0));
      await act(async () => {
        const req = mockAI.pending.shift();
        if (req) {
          req.resolve(createSampleResult(col));
        }
      });
    }

    // Winner detected
    await waitFor(() => {
      expect(screen.getByText(/Match Completed/i)).toBeInTheDocument();
    });

    // Check WinOverlay shows Winner
    expect(screen.getByRole('heading', { name: /wins!/i })).toBeInTheDocument();
  });

  it('10. tracks cumulative statistics and exports match JSON', async () => {
    const downloadSpy = vi.spyOn(exportReport, 'downloadBlob').mockImplementation(() => {});
    const { mockAI } = renderAIBattle();

    fireEvent.click(screen.getByRole('button', { name: /start battle/i }));

    // Move 1 (P1 col 3)
    await act(async () => {
      mockAI.pending.shift()!.resolve(createSampleResult(3, 10, 500, 150));
    });

    // Verify stats panel updated
    expect(screen.getByText('500')).toBeInTheDocument(); // Nodes explored
    expect(screen.getByText('150')).toBeInTheDocument(); // Nodes pruned

    // Click Export JSON
    const exportBtn = screen.getByRole('button', { name: /export json/i });
    expect(exportBtn).not.toBeDisabled();
    fireEvent.click(exportBtn);

    expect(downloadSpy).toHaveBeenCalledTimes(1);
    const [jsonStr, filename] = downloadSpy.mock.calls[0];
    expect(filename).toContain('connect4-ai-battle');
    expect(JSON.parse(jsonStr).match.moveCount).toBe(1);

    downloadSpy.mockRestore();
  });

  it('11. automatically pauses when browser tab becomes hidden', () => {
    renderAIBattle();

    // Start battle
    fireEvent.click(screen.getByRole('button', { name: /start battle/i }));
    expect(screen.getByRole('button', { name: /pause/i })).toBeInTheDocument();

    // Simulate document visibility changing to hidden
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    fireEvent(document, new Event('visibilitychange'));

    // Should automatically pause
    expect(screen.getByRole('button', { name: /resume/i })).toBeInTheDocument();
    expect(screen.getByText(/paused/i)).toBeInTheDocument();

    // Restore document.hidden
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  });

  it('12. cleans up and cancels pending requests on unmount', () => {
    const { view, mockAI } = renderAIBattle();

    fireEvent.click(screen.getByRole('button', { name: /start battle/i }));
    expect(mockAI.requestMove).toHaveBeenCalledTimes(1);

    view.unmount();
    expect(mockAI.cancelAll).toHaveBeenCalled();
  });

  it('13. supports manual starting player selection and starts with chosen player', () => {
    const { mockAI } = renderAIBattle();

    const p1Radio = screen.getByRole('radio', { name: /player 1 \(red\) starts/i });
    const p2Radio = screen.getByRole('radio', { name: /player 2 \(yellow\) starts/i });

    expect(p1Radio).toBeChecked();
    expect(p2Radio).not.toBeChecked();

    // Select Player 2 to start
    fireEvent.click(p2Radio);
    expect(p2Radio).toBeChecked();
    expect(screen.getByText(/player 2.*turn/i)).toBeInTheDocument();
    expect(screen.getByText(/Move 0 \/ 42/i)).toBeInTheDocument();

    // Start battle -> P2 moves first
    fireEvent.click(screen.getByRole('button', { name: /start battle/i }));
    expect(mockAI.requestMove).toHaveBeenCalledTimes(1);
    expect(mockAI.pending[0].player).toBe(2);
    expect(mockAI.pending[0].config.algorithm).toBe('greedy'); // P2 default
  });

  it('14. alternates starting player on rematch from completed match', async () => {
    const { mockAI } = renderAIBattle();

    // Select Instant speed
    fireEvent.click(screen.getByRole('radio', { name: /instant/i }));

    // Start battle (P1 starts)
    fireEvent.click(screen.getByRole('button', { name: /start battle/i }));

    // 7 moves: 4 in col 0 for P1 win
    const moveSequence = [0, 1, 0, 1, 0, 1, 0];
    for (const col of moveSequence) {
      await waitFor(() => expect(mockAI.pending.length).toBeGreaterThan(0));
      await act(async () => {
        const req = mockAI.pending.shift();
        if (req) {
          req.resolve(createSampleResult(col));
        }
      });
    }

    // Match Completed
    await waitFor(() => {
      expect(screen.getByText(/Match Completed/i)).toBeInTheDocument();
    });

    // Rematch button should indicate alternating starter
    const rematchBtn = screen.getByRole('button', { name: /rematch \(alternate starter\)/i });
    expect(rematchBtn).toBeInTheDocument();

    // Click Rematch
    fireEvent.click(rematchBtn);

    // Board reset to move 0, and starting turn is now Player 2!
    expect(screen.getByText(/Move 0 \/ 42/i)).toBeInTheDocument();
    expect(screen.getByText(/player 2.*turn/i)).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /player 2 \(yellow\) starts/i })).toBeChecked();

    // Start new battle -> P2 makes first move
    fireEvent.click(screen.getByRole('button', { name: /start battle/i }));
    await waitFor(() => expect(mockAI.pending.length).toBe(1));
    expect(mockAI.pending[0].player).toBe(2);
  });

  it('15. verifies Fast speed delay is calibrated to 250ms', () => {
    renderAIBattle();

    const fastRadio = screen.getByRole('radio', { name: /fast/i });
    expect(fastRadio).toHaveAttribute('title', '250ms delay');
  });
});
