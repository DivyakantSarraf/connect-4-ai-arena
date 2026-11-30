import { Link } from 'react-router-dom';
import { LogOut, RotateCcw } from 'lucide-react';
import { GameBoard } from '../../components/game/GameBoard';
import { GameStatus } from '../../components/game/GameStatus';
import { TurnIndicator } from '../../components/game/TurnIndicator';
import { WinOverlay } from '../../components/game/WinOverlay';
import { Button } from '../../components/ui/Button';
import { buttonVariants } from '../../components/ui/buttonVariants';
import { GameProvider } from '../../hooks/GameProvider';
import { useGameState } from '../../hooks/useGameState';

function LocalGameContent() {
  const {
    state,
    lastMove,
    dropInColumn,
    restartGame,
    rematchGame,
  } = useGameState();

  const winnerPlayer = state.winner?.winner ?? null;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-text-primary">
            Local Player vs Player
          </h1>
          <p className="text-sm text-text-secondary">
            Take turns dropping pieces on the same device. First to connect four wins.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => restartGame()}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Restart
          </Button>
          <Link to="/" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Exit
          </Link>
        </div>
      </div>

      <TurnIndicator
        currentPlayer={state.currentPlayer}
        status={state.status}
        winner={winnerPlayer}
      />

      <GameStatus
        status={state.status}
        currentPlayer={state.currentPlayer}
        winner={winnerPlayer}
        moveCount={state.moveCount}
      />

      <GameBoard
        board={state.board}
        currentPlayer={state.currentPlayer}
        status={state.status}
        winner={state.winner}
        lastMove={lastMove}
        onSelectColumn={dropInColumn}
      />

      <WinOverlay
        status={state.status}
        winner={winnerPlayer}
        moveCount={state.moveCount}
        onRematch={rematchGame}
      />
    </div>
  );
}

/** Local two-player Connect Four screen backed by GameProvider. */
export function LocalGamePage() {
  return (
    <GameProvider>
      <LocalGameContent />
    </GameProvider>
  );
}
