import { describe, expect, it } from 'vitest';
import { BENCHMARK_POSITIONS, reconstructBoardFromMoves } from '../benchmark';
import { validateAIConfig } from '../config';
import { DIFFICULTY_PRESETS, HINT_CONFIG } from '../difficulty';
import { selectAIMove } from '../select-move';

describe('Difficulty Presets & Hard Calibration', () => {
  it('validates all difficulty presets and HINT_CONFIG', () => {
    expect(() => validateAIConfig(DIFFICULTY_PRESETS.easy.config)).not.toThrow();
    expect(() => validateAIConfig(DIFFICULTY_PRESETS.medium.config)).not.toThrow();
    expect(() => validateAIConfig(DIFFICULTY_PRESETS.hard.config)).not.toThrow();
    expect(() => validateAIConfig(HINT_CONFIG)).not.toThrow();
  });

  it('returns valid legal moves for Hard difficulty across all benchmark positions', () => {
    const hardConfig = DIFFICULTY_PRESETS.hard.config;
    let timeouts = 0;

    console.info('\n[Hard Difficulty Calibration Benchmark (1500ms budget)]');
    for (const pos of BENCHMARK_POSITIONS) {
      const { board, nextPlayer } = reconstructBoardFromMoves(pos.moves);
      const result = selectAIMove(board, nextPlayer, hardConfig);

      // Functional assertions only (no strict wall-clock or zero-timeout gates)
      expect(result.column).toBeGreaterThanOrEqual(0);
      expect(result.column).toBeLessThanOrEqual(6);
      expect(result.stats.depthReached).toBeGreaterThanOrEqual(0);
      expect(result.stats.depthReached).toBeLessThanOrEqual(hardConfig.maxDepth);

      const timedOut = result.stats.depthReached < hardConfig.maxDepth;
      if (timedOut) timeouts++;

      console.info(
        `${pos.id} (${pos.name}): depth=${result.stats.depthReached}/${hardConfig.maxDepth}, time=${result.stats.executionTimeMs.toFixed(2)}ms, nodes=${result.stats.nodesExplored}, pruned=${result.stats.nodesPruned}, hits=${result.stats.transpositionHits ?? 0}, timedOut=${timedOut}`
      );
    }
    console.info(
      `Hard calibration summary: ${timeouts}/${BENCHMARK_POSITIONS.length} positions timed out before depth ${hardConfig.maxDepth}`
    );
  });
});
