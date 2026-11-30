import type { AIConfig } from '../types/ai';
import { createAIConfig } from './config';

export type DifficultyLevel = 'easy' | 'medium' | 'hard';

export interface DifficultyPreset {
  level: DifficultyLevel;
  label: string;
  summary: string;
  config: AIConfig;
}

/**
 * Calibrated difficulty configurations mapped to Phase 2 AI strategies.
 */
export const DIFFICULTY_PRESETS: Record<DifficultyLevel, DifficultyPreset> = {
  easy: {
    level: 'easy',
    label: 'Easy',
    summary: 'Greedy (1-ply) • Takes wins & blocks, 25% non-critical variation',
    config: createAIConfig({
      algorithm: 'greedy',
      maxDepth: 1,
      moveOrdering: true,
      blunderRate: 0.25,
      personality: 'balanced',
    }),
  },
  medium: {
    level: 'medium',
    label: 'Medium',
    summary: 'Alpha-Beta (Depth 4) • Deterministic tactical search',
    config: createAIConfig({
      algorithm: 'alpha-beta',
      maxDepth: 4,
      moveOrdering: true,
      personality: 'balanced',
    }),
  },
  hard: {
    level: 'hard',
    label: 'Hard',
    summary: 'Iterative Deepening + TT (Up to Depth 6, 1.5s budget)',
    config: createAIConfig({
      algorithm: 'iterative-deepening',
      maxDepth: 6,
      moveOrdering: true,
      timeLimitMs: 1500,
      useTranspositionTable: true,
      personality: 'balanced',
    }),
  },
};

/**
 * Configuration used when a human requests an AI hint during Player vs AI.
 */
export const HINT_CONFIG: AIConfig = createAIConfig({
  algorithm: 'alpha-beta',
  maxDepth: 4,
  moveOrdering: true,
  personality: 'balanced',
});
