import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { LocalGamePage } from '../LocalGamePage';

function renderLocalGame() {
  return render(
    <MemoryRouter>
      <LocalGamePage />
    </MemoryRouter>
  );
}

describe('LocalGamePage', () => {
  it('renders a 6x7 grid (42 cells) and starts with Player 1', () => {
    renderLocalGame();
    expect(screen.getByRole('grid', { name: /connect four board/i })).toBeInTheDocument();
    expect(screen.getAllByRole('gridcell')).toHaveLength(42);
    expect(screen.getByText(/player 1's turn \(red\)/i)).toBeInTheDocument();
    expect(screen.getByText(/move 0 \/ 42/i)).toBeInTheDocument();
  });

  it('drops pieces on column click, alternates turns, and increments move count', () => {
    renderLocalGame();

    fireEvent.click(screen.getByRole('button', { name: /drop piece in column 4/i }));
    expect(screen.getByText(/move 1 \/ 42/i)).toBeInTheDocument();
    expect(screen.getByText(/player 2's turn \(yellow\)/i)).toBeInTheDocument();
    expect(
      screen.getByRole('gridcell', { name: /row 6, column 4: player 1 \(red\)/i })
    ).toBeInTheDocument();
  });

  it('detects a win, displays WinOverlay, and supports Rematch with colour swap', () => {
    renderLocalGame();

    // P1: col 1, P2: col 7, P1: col 2, P2: col 7, P1: col 3, P2: col 7, P1: col 4
    const cols = [1, 7, 2, 7, 3, 7, 4];
    for (const col of cols) {
      fireEvent.click(
        screen.getByRole('button', { name: new RegExp(`drop piece in column ${col}`, 'i') })
      );
    }

    expect(screen.getByText(/player 1 wins!/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /rematch/i }));

    // Rematch swaps starting player to Player 2
    expect(screen.getByText(/move 0 \/ 42/i)).toBeInTheDocument();
    expect(screen.getByText(/player 2's turn \(yellow\)/i)).toBeInTheDocument();
  });

  it('restarts the game when Restart is clicked', () => {
    renderLocalGame();

    fireEvent.click(screen.getByRole('button', { name: /drop piece in column 1/i }));
    expect(screen.getByText(/move 1 \/ 42/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /restart/i }));
    expect(screen.getByText(/move 0 \/ 42/i)).toBeInTheDocument();
    expect(screen.getByText(/player 1's turn \(red\)/i)).toBeInTheDocument();
  });

  it('supports starting the game via keyboard (Arrow + Enter and number keys) without prior mouse click', () => {
    renderLocalGame();

    // ArrowRight selects center column (col 3 -> Column 4), Enter drops P1 piece
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(screen.getByText(/move 1 \/ 42/i)).toBeInTheDocument();
    expect(
      screen.getByRole('gridcell', { name: /row 6, column 4: player 1 \(red\)/i })
    ).toBeInTheDocument();

    // Number key '2' drops P2 piece in Column 2
    fireEvent.keyDown(window, { key: '2' });
    expect(screen.getByText(/move 2 \/ 42/i)).toBeInTheDocument();
    expect(
      screen.getByRole('gridcell', { name: /row 6, column 2: player 2 \(yellow\)/i })
    ).toBeInTheDocument();
  });
});
