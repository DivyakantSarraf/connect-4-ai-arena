import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Eye, EyeOff, LogOut, RotateCcw } from 'lucide-react';
import { DIFFICULTY_PRESETS } from '../../ai/difficulty';
import { GameBoard } from '../../components/game/GameBoard';
import { GameStatus } from '../../components/game/GameStatus';
import { TurnIndicator } from '../../components/game/TurnIndicator';
import { WinOverlay } from '../../components/game/WinOverlay';
import { Button } from '../../components/ui/Button';
import { buttonVariants } from '../../components/ui/buttonVariants';
import { GameProvider } from '../../hooks/GameProvider';
import { AIAnalysisPanel } from './components/AIAnalysisPanel';
import { DifficultySelector } from './components/DifficultySelector';
import {
  useSinglePlayerGame,
  type SinglePlayerServices,
} from './hooks/useSinglePlayerGame';

function SinglePlayerContent({ services }: { services?: SinglePlayerServices }) {
  const [showAnalysis, setShowAnalysis] = useState(true);
  const {
    state,
    lastMove,
    difficulty,
    isAITurn,
    isAIThinking,
    isHintLoading,
    canHumanMove,
    lastAIResult,
    hintResult,
    aiError,
    handleHumanMove,
    requestHint,
    changeDifficulty,
    retryAI,
    restart,
    rematch,
  } = useSinglePlayerGame(services);

  const winnerPlayer = state.winner?.winner ?? null;
  const aiLabel = `AI (${DIFFICULTY_PRESETS[difficulty].label})`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-text-primary">
            Player vs AI
          </h1>
          <p className="text-sm text-text-secondary">
            Compete against our Minimax &amp; Alpha-Beta engine running in a Web Worker.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setShowAnalysis((prev) => !prev)}
            aria-expanded={showAnalysis}
          >
            {showAnalysis ? (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            )}
            {showAnalysis ? 'Hide AI Panel' : 'Show AI Panel'}
          </Button>
          <Button variant="secondary" size="sm" onClick={restart}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Restart
          </Button>
          <Link to="/" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Exit
          </Link>
        </div>
      </div>

      <DifficultySelector value={difficulty} onChange={changeDifficulty} />

      {aiError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-error/40 bg-error/10 px-4 py-3 text-sm text-error"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{aiError}</span>
          </div>
          {isAITurn && (
            <Button variant="secondary" size="sm" onClick={retryAI}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry AI Move
            </Button>
          )}
        </div>
      )}

      <div
        className={
          showAnalysis
            ? 'grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] items-start'
            : 'mx-auto max-w-2xl'
        }
      >
        <div className="space-y-4">
          <TurnIndicator
            currentPlayer={state.currentPlayer}
            status={state.status}
            winner={winnerPlayer}
            player1Label="You"
            player2Label={aiLabel}
            aiThinking={isAIThinking}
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
            disabled={!canHumanMove}
            hintColumn={hintResult?.column ?? null}
            onSelectColumn={handleHumanMove}
            onRequestHint={requestHint}
          />

          <WinOverlay
            status={state.status}
            winner={winnerPlayer}
            moveCount={state.moveCount}
            player1Label="You"
            player2Label={aiLabel}
            rematchLabel="Rematch (Alternate First)"
            onRematch={rematch}
          />
        </div>

        {showAnalysis && (
          <AIAnalysisPanel
            isThinking={isAIThinking}
            isHintLoading={isHintLoading}
            lastAIResult={lastAIResult}
            hintResult={hintResult}
            aiError={aiError}
          />
        )}
      </div>
    </div>
  );
}

/**
 * Isolated Player vs AI screen backed by its own GameProvider instance.
 */
export function SinglePlayerPage({
  services,
}: {
  services?: SinglePlayerServices;
}) {
  return (
    <GameProvider>
      <SinglePlayerContent services={services} />
    </GameProvider>
  );
}
