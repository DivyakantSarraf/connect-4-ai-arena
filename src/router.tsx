import { createBrowserRouter } from 'react-router-dom';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { Shell } from './components/layout/Shell';
import { AIBattlePage } from './features/ai-battle/AIBattlePage';
import { LazyLaboratoryPage } from './features/ai-laboratory/LazyLaboratoryPage';
import { HomePage } from './features/home/HomePage';
import { LocalGamePage } from './features/local-game/LocalGamePage';
import { SinglePlayerPage } from './features/single-player/SinglePlayerPage';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Shell />,
    children: [
      {
        index: true,
        element: (
          <ErrorBoundary fallbackTitle="Failed to load Home">
            <HomePage />
          </ErrorBoundary>
        ),
      },
      {
        path: 'play/local',
        element: (
          <ErrorBoundary fallbackTitle="Game Error">
            <LocalGamePage />
          </ErrorBoundary>
        ),
      },
      {
        path: 'play/ai',
        element: (
          <ErrorBoundary fallbackTitle="Player vs AI Error">
            <SinglePlayerPage />
          </ErrorBoundary>
        ),
      },
      {
        path: 'play/ai-battle',
        element: (
          <ErrorBoundary fallbackTitle="AI Battle Error">
            <AIBattlePage />
          </ErrorBoundary>
        ),
      },
      {
        path: 'lab',
        element: (
          <ErrorBoundary fallbackTitle="AI Laboratory Error">
            <LazyLaboratoryPage />
          </ErrorBoundary>
        ),
      },
    ],
  },
]);
