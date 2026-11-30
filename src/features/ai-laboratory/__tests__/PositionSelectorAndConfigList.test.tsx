import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { AIService } from '../../../ai/ai-service';
import { BENCHMARK_POSITIONS } from '../../../ai/benchmark';
import type { AIResult } from '../../../types/ai';
import { ExperimentConfigList } from '../components/ExperimentConfigList';
import { PositionSelector } from '../components/PositionSelector';
import { useAILaboratory } from '../hooks/useAILaboratory';

function LabSubstep2Harness({ aiService }: { aiService?: AIService }) {
  const lab = useAILaboratory(aiService ? { aiService } : undefined);

  return (
    <div>
      <div data-testid="moves-json">{JSON.stringify(lab.moves)}</div>
      <div data-testid="config-ids">{lab.configs.map((c) => c.id).join(',')}</div>
      <button
        type="button"
        disabled={lab.isRunning || lab.isTerminal}
        onClick={() => {
          void lab.runExperiment();
        }}
      >
        Run Benchmark
      </button>

      <PositionSelector
        positionId={lab.positionId}
        positionName={lab.positionName}
        moves={lab.moves}
        board={lab.board}
        sideToMove={lab.sideToMove}
        winner={lab.winner}
        isTerminal={lab.isTerminal}
        positionError={lab.positionError}
        disabled={lab.isRunning}
        onSelectPreset={lab.selectPreset}
        onDropColumn={lab.dropBoardColumn}
        onUndo={lab.undoLastMove}
        onClear={lab.clearBoard}
        onApplySequence={lab.applyMoveSequence}
      />

      <ExperimentConfigList
        configs={lab.configs}
        disabled={lab.isRunning}
        onAdd={lab.addConfig}
        onRemove={lab.removeConfig}
        onUpdateConfig={lab.updateConfig}
        onUpdateName={lab.updateConfigName}
      />
    </div>
  );
}

describe('AI Laboratory Sub-step 2: PositionSelector & ExperimentConfigList', () => {
  it('supports all six benchmark presets (B01–B06) and displays correct side to move', () => {
    render(<LabSubstep2Harness />);

    const presetSelect = screen.getByLabelText(/benchmark preset/i);

    for (const preset of BENCHMARK_POSITIONS) {
      fireEvent.change(presetSelect, { target: { value: preset.id } });
      expect(screen.getByTestId('moves-json')).toHaveTextContent(JSON.stringify(preset.moves));

      const expectedPlayer = preset.moves.length % 2 === 0 ? 1 : 2;
      const expectedColor = expectedPlayer === 1 ? 'Red' : 'Yellow';
      expect(
        screen.getByText(new RegExp(`Player ${expectedPlayer} \\(${expectedColor}\\) to move`, 'i'))
      ).toBeInTheDocument();
    }
  });

  it('supports interactive GameBoard move construction, Undo Last Move, and Clear Board', () => {
    render(<LabSubstep2Harness />);

    // Start from B01 empty board
    fireEvent.change(screen.getByLabelText(/benchmark preset/i), { target: { value: 'B01' } });
    expect(screen.getByTestId('moves-json')).toHaveTextContent('[]');
    expect(screen.getByText(/Player 1 \(Red\) to move/i)).toBeInTheDocument();

    // Drop in column 4 (0-based 3)
    fireEvent.click(screen.getByRole('button', { name: /drop piece in column 4/i }));
    expect(screen.getByTestId('moves-json')).toHaveTextContent('[3]');
    expect(screen.getByText(/Player 2 \(Yellow\) to move/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/move sequence/i)).toHaveValue('4');

    // Drop in column 2 (0-based 1)
    fireEvent.click(screen.getByRole('button', { name: /drop piece in column 2/i }));
    expect(screen.getByTestId('moves-json')).toHaveTextContent('[3,1]');
    expect(screen.getByText(/Player 1 \(Red\) to move/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/move sequence/i)).toHaveValue('4 2');

    // Undo Last Move
    fireEvent.click(screen.getByRole('button', { name: /undo last move/i }));
    expect(screen.getByTestId('moves-json')).toHaveTextContent('[3]');
    expect(screen.getByLabelText(/move sequence/i)).toHaveValue('4');

    // Clear Board
    fireEvent.click(screen.getByRole('button', { name: /clear board/i }));
    expect(screen.getByTestId('moves-json')).toHaveTextContent('[]');
    expect(screen.getByLabelText(/move sequence/i)).toHaveValue('');
  });

  it('parses 1-based move sequences into 0-based indices and validates invalid/illegal/post-terminal moves', () => {
    render(<LabSubstep2Harness />);

    const input = screen.getByLabelText(/move sequence/i);
    const applyBtn = screen.getByRole('button', { name: /apply sequence/i });

    // Valid 1-based sequence
    fireEvent.change(input, { target: { value: '4, 4, 3' } });
    fireEvent.click(applyBtn);
    expect(screen.getByTestId('moves-json')).toHaveTextContent('[3,3,2]');
    expect(screen.getByText(/Player 2 \(Yellow\) to move/i)).toBeInTheDocument();

    // Invalid column out of range
    fireEvent.change(input, { target: { value: '1 8' } });
    fireEvent.click(applyBtn);
    expect(screen.getByRole('alert')).toHaveTextContent(/out of range/i);
    expect(screen.getByTestId('moves-json')).toHaveTextContent('[3,3,2]'); // unchanged

    // Illegal sequence (7 pieces in column 1 -> column full)
    fireEvent.change(input, { target: { value: '1 1 1 1 1 1 1' } });
    fireEvent.click(applyBtn);
    expect(screen.getByRole('alert')).toHaveTextContent(/column 1 is full/i);

    // Moves after a terminal winning position (P1 wins on move 7 in col 1; move 8 in col 3 is illegal)
    fireEvent.change(input, { target: { value: '1 2 1 2 1 2 1 3' } });
    fireEvent.click(applyBtn);
    expect(screen.getByRole('alert')).toHaveTextContent(/already reached a terminal position/i);

    // Exact terminal winning position parses, shows warning, and disables Run Benchmark
    fireEvent.change(input, { target: { value: '1 2 1 2 1 2 1' } });
    fireEvent.click(applyBtn);
    expect(screen.getByRole('button', { name: /run benchmark/i })).toBeDisabled();
    expect(screen.getByText(/Terminal: Player 1 Won/i)).toBeInTheDocument();
  });

  it('manages 2–4 configurations with stable unique IDs, editable names, depth caps, and Random seed', () => {
    render(<LabSubstep2Harness />);

    // Default 3 configs: C1, C2, C3
    expect(screen.getByTestId('config-ids')).toHaveTextContent('C1,C2,C3');
    expect(screen.getByText(/AI Configurations \(3 \/ 4\)/i)).toBeInTheDocument();

    // Remove C2 -> C1, C3 remain; add new -> gets stable unique ID C4
    fireEvent.click(screen.getByRole('button', { name: /remove configuration C2/i }));
    expect(screen.getByTestId('config-ids')).toHaveTextContent('C1,C3');
    expect(screen.getByRole('button', { name: /remove configuration C1/i })).toBeDisabled(); // Min 2 enforced

    fireEvent.click(screen.getByRole('button', { name: /add configuration/i }));
    expect(screen.getByTestId('config-ids')).toHaveTextContent('C1,C3,C4');

    fireEvent.click(screen.getByRole('button', { name: /add configuration/i }));
    expect(screen.getByTestId('config-ids')).toHaveTextContent('C1,C3,C4,C5');
    expect(screen.getByRole('button', { name: /add configuration/i })).toBeDisabled(); // Max 4 enforced

    // Edit C1 name
    const c1Name = screen.getByLabelText(/configuration C1 name/i);
    fireEvent.change(c1Name, { target: { value: 'Seeded Random Baseline' } });
    expect(c1Name).toHaveValue('Seeded Random Baseline');

    // Switch C1 to Random and set optional seed
    const c1Algo = screen.getByLabelText(/algorithm/i, { selector: '#lab-config-C1-algorithm' });
    fireEvent.change(c1Algo, { target: { value: 'random' } });
    const c1Seed = screen.getByLabelText(/random seed/i, { selector: '#lab-config-C1-seed' });
    fireEvent.change(c1Seed, { target: { value: '777' } });
    expect(screen.getByText(/Random • Seed 777/i)).toBeInTheDocument();

    // Verify Minimax depth cap (1–5) vs Alpha-Beta depth cap (1–8)
    const c3Algo = screen.getByLabelText(/algorithm/i, { selector: '#lab-config-C3-algorithm' });
    fireEvent.change(c3Algo, { target: { value: 'minimax' } });
    const c3Depth = screen.getByLabelText(/search depth/i, { selector: '#lab-config-C3-depth' });
    expect(c3Depth.querySelectorAll('option')).toHaveLength(5);

    const c4Depth = screen.getByLabelText(/search depth/i, { selector: '#lab-config-C4-depth' });
    expect(c4Depth.querySelectorAll('option')).toHaveLength(8);
  });

  it('locks position and configuration editing while an experiment is running', async () => {
    let resolvePending: ((res: AIResult) => void) | null = null;
    const mockService = {
      requestMove: vi.fn(
        () =>
          new Promise<AIResult>((resolve) => {
            resolvePending = resolve;
          })
      ),
      cancelAll: vi.fn(),
      terminate: vi.fn(),
    } as unknown as AIService;

    render(<LabSubstep2Harness aiService={mockService} />);

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /run benchmark/i }));
    });

    expect(screen.getByText(/locked during experiment/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/benchmark preset/i)).toBeDisabled();
    expect(screen.getByLabelText(/move sequence/i)).toBeDisabled();
    expect(screen.getByLabelText(/configuration C1 name/i)).toBeDisabled();
    expect(screen.getByLabelText(/algorithm/i, { selector: '#lab-config-C1-algorithm' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /add configuration/i })).toBeDisabled();

    // Cleanly resolve/unmount without hanging promise
    if (resolvePending) {
      await act(async () => {
        resolvePending!({
          column: 3,
          score: 0,
          stats: {
            nodesExplored: 1,
            nodesPruned: 0,
            depthReached: 1,
            executionTimeMs: 1,
            evaluationScore: 0,
            moveScores: { 3: 0 },
            topMoves: [{ column: 3, score: 0, rank: 1 }],
          },
          explanation: 'test',
        });
      });
    }
  });
});
