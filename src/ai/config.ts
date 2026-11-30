import { BOARD_COLS, BOARD_ROWS, TOTAL_CELLS } from '../lib/constants';
import {
  AIConfigError,
  type AIConfig,
  type AIPersonality,
  type EvaluationWeights,
} from '../types/ai';

export const DEFAULT_EVALUATION_WEIGHTS: Readonly<EvaluationWeights> = {
  win: 1_000_000,
  threeInRowOpen: 50,
  twoInRowOpen: 10,
  opponentThreeOpen: -55,
  opponentTwoOpen: -8,
  centerColumn: 6,
  adjacentCenter: 3,
};

export const PERSONALITY_PRESETS: Record<
  Exclude<AIPersonality, 'custom'>,
  EvaluationWeights
> = {
  balanced: { ...DEFAULT_EVALUATION_WEIGHTS },
  aggressive: {
    win: 1_000_000,
    threeInRowOpen: 70,
    twoInRowOpen: 16,
    opponentThreeOpen: -45,
    opponentTwoOpen: -6,
    centerColumn: 8,
    adjacentCenter: 4,
  },
  defensive: {
    win: 1_000_000,
    threeInRowOpen: 40,
    twoInRowOpen: 8,
    opponentThreeOpen: -85,
    opponentTwoOpen: -14,
    centerColumn: 6,
    adjacentCenter: 3,
  },
};

/** Total number of 4-cell windows on a standard 6x7 board (24 H + 21 V + 24 D). */
const TOTAL_WINDOWS =
  BOARD_ROWS * (BOARD_COLS - 3) +
  (BOARD_ROWS - 3) * BOARD_COLS +
  2 * (BOARD_ROWS - 3) * (BOARD_COLS - 3);

/**
 * Computes an upper bound on the magnitude of any non-terminal heuristic evaluation
 * so we can guarantee terminal scores (`weights.win - TOTAL_CELLS`) strictly dominate.
 */
export function computeMaxNonTerminalBound(weights: EvaluationWeights): number {
  const maxWindowMagnitude = Math.max(
    Math.abs(weights.threeInRowOpen),
    Math.abs(weights.twoInRowOpen),
    Math.abs(weights.opponentThreeOpen),
    Math.abs(weights.opponentTwoOpen)
  );
  const maxCenterContribution =
    BOARD_ROWS * Math.abs(weights.centerColumn) +
    2 * BOARD_ROWS * Math.abs(weights.adjacentCenter);

  return TOTAL_WINDOWS * maxWindowMagnitude + maxCenterContribution;
}

/** Validates an AIConfig and throws AIConfigError if any field is invalid. */
export function validateAIConfig(config: AIConfig): void {
  if (!Number.isInteger(config.maxDepth) || config.maxDepth < 1 || config.maxDepth > TOTAL_CELLS) {
    throw new AIConfigError(
      `maxDepth must be an integer between 1 and ${TOTAL_CELLS}, received ${config.maxDepth}`
    );
  }

  if (config.timeLimitMs !== undefined) {
    if (!Number.isFinite(config.timeLimitMs) || config.timeLimitMs <= 0) {
      throw new AIConfigError(
        `timeLimitMs must be a finite number greater than 0, received ${config.timeLimitMs}`
      );
    }
  }

  if (config.blunderRate !== undefined) {
    if (
      !Number.isFinite(config.blunderRate) ||
      config.blunderRate < 0 ||
      config.blunderRate > 0.5
    ) {
      throw new AIConfigError(
        `blunderRate must be a finite number in [0, 0.5], received ${config.blunderRate}`
      );
    }
  }

  if (config.seed !== undefined && !Number.isFinite(config.seed)) {
    throw new AIConfigError(`seed must be a finite number, received ${config.seed}`);
  }

  const weightEntries = Object.entries(config.weights) as Array<
    [keyof EvaluationWeights, number]
  >;
  for (const [key, value] of weightEntries) {
    if (!Number.isFinite(value)) {
      throw new AIConfigError(`weights.${key} must be a finite number, received ${value}`);
    }
  }

  if (config.weights.win <= 0) {
    throw new AIConfigError(`weights.win must be greater than 0, received ${config.weights.win}`);
  }

  const maxNonTerminal = computeMaxNonTerminalBound(config.weights);
  if (config.weights.win - TOTAL_CELLS <= maxNonTerminal) {
    throw new AIConfigError(
      `Terminal dominance violated: weights.win (${config.weights.win}) - ${TOTAL_CELLS} must exceed maxNonTerminalBound (${maxNonTerminal})`
    );
  }
}

/** Helper to construct a validated AIConfig with sensible defaults. */
export function createAIConfig(
  overrides: Partial<Omit<AIConfig, 'weights'>> & {
    weights?: Partial<EvaluationWeights>;
  } = {}
): AIConfig {
  const personality = overrides.personality ?? 'balanced';
  const baseWeights =
    personality !== 'custom'
      ? PERSONALITY_PRESETS[personality]
      : DEFAULT_EVALUATION_WEIGHTS;

  const config: AIConfig = {
    algorithm: overrides.algorithm ?? 'alpha-beta',
    maxDepth: overrides.maxDepth ?? 4,
    moveOrdering: overrides.moveOrdering ?? true,
    timeLimitMs: overrides.timeLimitMs,
    personality,
    blunderRate: overrides.blunderRate,
    seed: overrides.seed,
    useTranspositionTable: overrides.useTranspositionTable,
    weights: {
      ...baseWeights,
      ...overrides.weights,
    },
  };

  validateAIConfig(config);
  return config;
}
