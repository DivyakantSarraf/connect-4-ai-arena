import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createAIConfig } from '../../../ai/config';
import { AIConfigForm } from '../AIConfigForm';

describe('AIConfigForm component', () => {
  it('renders default Alpha-Beta config with controls', () => {
    const config = createAIConfig({
      algorithm: 'alpha-beta',
      maxDepth: 4,
      moveOrdering: true,
      useTranspositionTable: false,
    });
    const onChange = vi.fn();

    render(<AIConfigForm value={config} onChange={onChange} idPrefix="test-ai" />);

    expect(screen.getByLabelText(/algorithm/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/search depth/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/style \/ personality/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/center-first move ordering/i)).toBeChecked();
    expect(screen.getByLabelText(/transposition table/i)).not.toBeChecked();
  });

  it('switches algorithm to Minimax and clamps depth to <= 5', () => {
    const config = createAIConfig({
      algorithm: 'alpha-beta',
      maxDepth: 6,
    });
    const onChange = vi.fn();

    render(<AIConfigForm value={config} onChange={onChange} idPrefix="test-ai" />);

    const algoSelect = screen.getByLabelText(/algorithm/i);
    fireEvent.change(algoSelect, { target: { value: 'minimax' } });

    expect(onChange).toHaveBeenCalledTimes(1);
    const updated = onChange.mock.calls[0][0];
    expect(updated.algorithm).toBe('minimax');
    expect(updated.maxDepth).toBe(5); // Clamped from 6 to 5
    expect(updated.moveOrdering).toBe(false);
  });

  it('switches to Iterative Deepening and provides default timeLimitMs', () => {
    const config = createAIConfig({
      algorithm: 'alpha-beta',
      maxDepth: 4,
    });
    const onChange = vi.fn();

    render(<AIConfigForm value={config} onChange={onChange} idPrefix="test-ai" />);

    const algoSelect = screen.getByLabelText(/algorithm/i);
    fireEvent.change(algoSelect, { target: { value: 'iterative-deepening' } });

    expect(onChange).toHaveBeenCalledTimes(1);
    const updated = onChange.mock.calls[0][0];
    expect(updated.algorithm).toBe('iterative-deepening');
    expect(updated.timeLimitMs).toBe(1500);
  });

  it('switches to Greedy and displays blunder rate slider', () => {
    const config = createAIConfig({
      algorithm: 'greedy',
      maxDepth: 1,
      blunderRate: 0.15,
    });
    const onChange = vi.fn();

    render(<AIConfigForm value={config} onChange={onChange} idPrefix="test-ai" />);

    expect(screen.getByLabelText(/blunder rate/i)).toBeInTheDocument();
    expect(screen.getByText('15%')).toBeInTheDocument();

    const slider = screen.getByLabelText(/blunder rate/i);
    fireEvent.change(slider, { target: { value: '0.25' } });

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0].blunderRate).toBe(0.25);
  });

  it('updates search depth on change', () => {
    const config = createAIConfig({
      algorithm: 'alpha-beta',
      maxDepth: 4,
    });
    const onChange = vi.fn();

    render(<AIConfigForm value={config} onChange={onChange} idPrefix="test-ai" />);

    const depthSelect = screen.getByLabelText(/search depth/i);
    fireEvent.change(depthSelect, { target: { value: '6' } });

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0].maxDepth).toBe(6);
  });

  it('updates personality preset and copies weights', () => {
    const config = createAIConfig({
      algorithm: 'alpha-beta',
      maxDepth: 4,
      personality: 'balanced',
    });
    const onChange = vi.fn();

    render(<AIConfigForm value={config} onChange={onChange} idPrefix="test-ai" />);

    const personalitySelect = screen.getByLabelText(/style \/ personality/i);
    fireEvent.change(personalitySelect, { target: { value: 'aggressive' } });

    expect(onChange).toHaveBeenCalledTimes(1);
    const updated = onChange.mock.calls[0][0];
    expect(updated.personality).toBe('aggressive');
    expect(updated.weights.threeInRowOpen).toBe(70); // Aggressive preset weight
  });

  it('toggles move ordering and transposition table', () => {
    const config = createAIConfig({
      algorithm: 'alpha-beta',
      maxDepth: 4,
      moveOrdering: true,
      useTranspositionTable: false,
    });
    const onChange = vi.fn();

    render(<AIConfigForm value={config} onChange={onChange} idPrefix="test-ai" />);

    const moCheckbox = screen.getByLabelText(/center-first move ordering/i);
    fireEvent.click(moCheckbox);
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ moveOrdering: false }));

    const ttCheckbox = screen.getByLabelText(/transposition table/i);
    fireEvent.click(ttCheckbox);
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ useTranspositionTable: true }));
  });

  it('respects disabled prop across all form controls', () => {
    const config = createAIConfig({
      algorithm: 'alpha-beta',
      maxDepth: 4,
    });
    const onChange = vi.fn();

    render(<AIConfigForm value={config} onChange={onChange} disabled idPrefix="test-ai" />);

    expect(screen.getByLabelText(/algorithm/i)).toBeDisabled();
    expect(screen.getByLabelText(/search depth/i)).toBeDisabled();
    expect(screen.getByLabelText(/style \/ personality/i)).toBeDisabled();
    expect(screen.getByLabelText(/center-first move ordering/i)).toBeDisabled();
    expect(screen.getByLabelText(/transposition table/i)).toBeDisabled();
  });

  it('displays validation alert when configuration is invalid', () => {
    // Config with negative win weight violating terminal dominance
    const invalidConfig = {
      ...createAIConfig(),
      weights: {
        ...createAIConfig().weights,
        win: -100,
      },
    };
    const onChange = vi.fn();

    render(<AIConfigForm value={invalidConfig} onChange={onChange} idPrefix="test-ai" />);

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(/weights\.win must be greater than 0/i);
  });

  it('exposes optional seed field when Random is selected and updates seed on input', () => {
    const config = createAIConfig({
      algorithm: 'random',
      maxDepth: 1,
    });
    const onChange = vi.fn();

    render(<AIConfigForm value={config} onChange={onChange} idPrefix="test-ai" />);

    const seedInput = screen.getByLabelText(/random seed/i);
    expect(seedInput).toBeInTheDocument();
    expect(screen.getByText(/unseeded \(math\.random\)/i)).toBeInTheDocument();

    fireEvent.change(seedInput, { target: { value: '42' } });
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ seed: 42 }));
  });

  it('allows clearing the seed field to restore unseeded behaviour', () => {
    const config = createAIConfig({
      algorithm: 'random',
      maxDepth: 1,
      seed: 99,
    });
    const onChange = vi.fn();

    render(<AIConfigForm value={config} onChange={onChange} idPrefix="test-ai" />);

    const seedInput = screen.getByLabelText(/random seed/i);
    expect(seedInput).toHaveValue(99);
    expect(screen.getByText(/seed: 99/i)).toBeInTheDocument();

    fireEvent.change(seedInput, { target: { value: '' } });
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ seed: undefined }));
  });
});
