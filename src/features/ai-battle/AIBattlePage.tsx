import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ChevronDown, ChevronUp, LogOut, Sliders } from 'lucide-react';
import { AIConfigForm } from '../../components/ai/AIConfigForm';
import { GameBoard } from '../../components/game/GameBoard';
import { GameStatus } from '../../components/game/GameStatus';
import { TurnIndicator } from '../../components/game/TurnIndicator';
import { WinOverlay } from '../../components/game/WinOverlay';
import { Button } from '../../components/ui/Button';
import { buttonVariants } from '../../components/ui/buttonVariants';
import { GameProvider } from '../../hooks/GameProvider';
import { BattleControls } from './components/BattleControls';
import { BattleStatsPanel } from './components/BattleStatsPanel';
import { useAIBattle, type AIBattleServices } from './hooks/useAIBattle';

export function AIBattleContent({ services }: { services?: AIBattleServices }) {
  const [showConfig, setShowConfig] = useState(true);

  const {
    state,
    lastMove,
    player1Config,
    player2Config,
    setPlayer1Config,
    setPlayer2Config,
    battleStatus,
    speed,
    setSpeed,
    heldResult,
    stats,
    error,
    isThinking,
    canEditConfig,
    startingPlayer,
    changeStartingPlayer,
    rematch,
    start,
    pause,
    resume,
    step,
    reset,
    exportMatchJSON,
  } = useAIBattle(services);

  const winnerPlayer = state.winner?.winner ?? null;
  const p1Label = `P1 Red (${player1Config.algorithm})`;
  const p2Label = `P2 Yellow (${player2Config.algorithm})`;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-text-primary">
            AI vs AI Arena
          </h1>
          <p className="text-sm text-text-secondary">
            Pit two distinct AI configurations against each other with real-time analytics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setShowConfig((prev) => !prev)}
            aria-expanded={showConfig}
          >
            <Sliders className="h-4 w-4" aria-hidden="true" />
            {showConfig ? 'Hide Config' : 'Configure AIs'}
            {showConfig ? (
              <ChevronUp className="h-3.5 w-3.5 ml-1 text-text-muted" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 ml-1 text-text-muted" aria-hidden="true" />
            )}
          </Button>

          <Link to="/" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Exit
          </Link>
        </div>
      </div>

      {/* Error alert banner */}
      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-error/40 bg-error/10 px-4 py-3 text-sm text-error"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* AI Configurations Section */}
      {showConfig && (
        <div className="rounded-2xl border border-border bg-bg-surface/50 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-mono uppercase tracking-wider text-text-secondary">
              AI Competitor Configurations
            </h2>
            {!canEditConfig && (
              <span className="text-xs text-warning bg-warning/10 px-2.5 py-0.5 rounded-full border border-warning/20">
                Configurations locked during match (Reset to edit)
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Player 1 Config */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-player1 shrink-0" aria-hidden="true" />
                <span className="text-xs font-bold uppercase tracking-wider text-player1">
                  Player 1 (Red)
                </span>
              </div>
              <AIConfigForm
                value={player1Config}
                onChange={setPlayer1Config}
                disabled={!canEditConfig}
                idPrefix="p1-config"
                compact
              />
            </div>

            {/* Player 2 Config */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-player2 shrink-0" aria-hidden="true" />
                <span className="text-xs font-bold uppercase tracking-wider text-player2">
                  Player 2 (Yellow)
                </span>
              </div>
              <AIConfigForm
                value={player2Config}
                onChange={setPlayer2Config}
                disabled={!canEditConfig}
                idPrefix="p2-config"
                compact
              />
            </div>
          </div>
        </div>
      )}

      {/* Match Controls */}
      <BattleControls
        status={battleStatus}
        speed={speed}
        isThinking={isThinking}
        heldResult={heldResult}
        startingPlayer={startingPlayer}
        canChangeStartingPlayer={canEditConfig}
        onStart={start}
        onPause={pause}
        onResume={resume}
        onStep={step}
        onReset={reset}
        onSpeedChange={setSpeed}
        onStartingPlayerChange={changeStartingPlayer}
      />

      {/* Main Grid: Board & Analytics Panel */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] items-start">
        {/* Left Column: Board display */}
        <div className="space-y-4">
          <TurnIndicator
            currentPlayer={state.currentPlayer}
            status={state.status}
            winner={winnerPlayer}
            player1Label={p1Label}
            player2Label={p2Label}
            aiThinking={isThinking}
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
            disabled={true} // Automated simulation: human clicks disabled
            onSelectColumn={() => {}}
          />

          <WinOverlay
            status={state.status}
            winner={winnerPlayer}
            moveCount={state.moveCount}
            player1Label={p1Label}
            player2Label={p2Label}
            rematchLabel="Rematch (Alternate Starter)"
            onRematch={rematch}
          />
        </div>

        {/* Right Column: Live Statistics & Telemetry */}
        <div className="space-y-4">
          <BattleStatsPanel
            player1Config={player1Config}
            player2Config={player2Config}
            stats={stats}
            moveCount={state.moveCount}
            onExportJSON={exportMatchJSON}
          />
        </div>
      </div>
    </div>
  );
}

/**
 * Isolated AI vs AI Arena screen backed by its own GameProvider instance.
 */
export function AIBattlePage({ services }: { services?: AIBattleServices }) {
  return (
    <GameProvider>
      <AIBattleContent services={services} />
    </GameProvider>
  );
}
