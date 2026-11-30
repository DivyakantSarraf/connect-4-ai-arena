import { describe, expect, it } from 'vitest';
import {
  computeMaxNonTerminalBound,
  createAIConfig,
  DEFAULT_EVALUATION_WEIGHTS,
  PERSONALITY_PRESETS,
  validateAIConfig,
} from '../config';
import { AIConfigError } from '../../types/ai';

describe('createAIConfig & validateAIConfig', () => {
  it('creates a valid default config with balanced weights', () => {
    const config = createAIConfig();
    expect(config.algorithm).toBe('alpha-beta');
    expect(config.maxDepth).toBe(4);
    expect(config.moveOrdering).toBe(true);
    expect(config.weights).toEqual(DEFAULT_EVALUATION_WEIGHTS);
  });

  it('applies aggressive and defensive personality presets', () => {
    const aggressive = createAIConfig({ personality: 'aggressive' });
    const defensive = createAIConfig({ personality: 'defensive' });

    expect(aggressive.weights).toEqual(PERSONALITY_PRESETS.aggressive);
    expect(defensive.weights).toEqual(PERSONALITY_PRESETS.defensive);
    expect(aggressive.weights.threeInRowOpen).toBeGreaterThan(
      defensive.weights.threeInRowOpen
    );
    expect(Math.abs(defensive.weights.opponentThreeOpen)).toBeGreaterThan(
      Math.abs(aggressive.weights.opponentThreeOpen)
    );
  });

  it('rejects invalid maxDepth values (0, negative, > 42, non-integer)', () => {
    expect(() => createAIConfig({ maxDepth: 0 })).toThrow(AIConfigError);
    expect(() => createAIConfig({ maxDepth: -2 })).toThrow(AIConfigError);
    expect(() => createAIConfig({ maxDepth: 43 })).toThrow(AIConfigError);
    expect(() => createAIConfig({ maxDepth: 2.5 })).toThrow(AIConfigError);
  });

  it('rejects invalid timeLimitMs values (0, negative, NaN, Infinity)', () => {
    expect(() => createAIConfig({ timeLimitMs: 0 })).toThrow(AIConfigError);
    expect(() => createAIConfig({ timeLimitMs: -100 })).toThrow(AIConfigError);
    expect(() => createAIConfig({ timeLimitMs: Number.NaN })).toThrow(AIConfigError);
    expect(() => createAIConfig({ timeLimitMs: Number.POSITIVE_INFINITY })).toThrow(
      AIConfigError
    );
  });

  it('rejects invalid blunderRate values (< 0, > 0.5, NaN)', () => {
    expect(() => createAIConfig({ blunderRate: -0.1 })).toThrow(AIConfigError);
    expect(() => createAIConfig({ blunderRate: 0.6 })).toThrow(AIConfigError);
    expect(() => createAIConfig({ blunderRate: Number.NaN })).toThrow(AIConfigError);
    expect(() => createAIConfig({ blunderRate: 0.3 })).not.toThrow();
  });

  it('rejects non-finite weights and non-positive win weights', () => {
    expect(() =>
      createAIConfig({ weights: { centerColumn: Number.NaN } })
    ).toThrow(AIConfigError);
    expect(() => createAIConfig({ weights: { win: 0 } })).toThrow(AIConfigError);
    expect(() => createAIConfig({ weights: { win: -100 } })).toThrow(AIConfigError);
  });

  it('enforces weights.win - 42 > maxNonTerminalBound for ply-adjusted terminal dominance', () => {
    const bound = computeMaxNonTerminalBound(DEFAULT_EVALUATION_WEIGHTS);
    expect(DEFAULT_EVALUATION_WEIGHTS.win - 42).toBeGreaterThan(bound);

    // Exactly at boundary (win - 42 === bound) must fail
    expect(() =>
      createAIConfig({
        weights: { win: bound + 42 },
      })
    ).toThrow(AIConfigError);

    // One above boundary (win - 42 === bound + 1) must pass
    const valid = createAIConfig({
      weights: { win: bound + 43 },
    });
    expect(() => validateAIConfig(valid)).not.toThrow();
  });
});
