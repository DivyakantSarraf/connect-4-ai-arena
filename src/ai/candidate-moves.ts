import type { CandidateMove } from '../types/ai';
import { CENTER_FIRST_ORDER } from './move-ordering';

const TIE_BREAK_RANK: Record<number, number> = Object.fromEntries(
  CENTER_FIRST_ORDER.map((col, idx) => [col, idx])
);

/**
 * Compares two candidate moves by score descending, breaking exact ties
 * deterministically using canonical center-first order [3, 2, 4, 1, 5, 0, 6].
 */
export function compareCandidateMoves(
  a: { column: number; score: number },
  b: { column: number; score: number }
): number {
  if (b.score !== a.score) {
    return b.score - a.score;
  }
  return (TIE_BREAK_RANK[a.column] ?? a.column) - (TIE_BREAK_RANK[b.column] ?? b.column);
}

/**
 * Selects the optimal column from a map of column -> score using
 * deterministic center-first tie-breaking.
 */
export function selectBestColumnFromScores(moveScores: Record<number, number>): number {
  const entries = Object.entries(moveScores).map(([col, score]) => ({
    column: Number(col),
    score,
  }));
  entries.sort(compareCandidateMoves);
  return entries[0].column;
}

/**
 * Builds the top-N (default 3) ranked candidate moves from a completed
 * set of root move scores, using deterministic center-first tie-breaking.
 */
export function buildTopMoves(
  moveScores: Record<number, number>,
  limit = 3
): CandidateMove[] {
  const sorted = Object.entries(moveScores)
    .map(([col, score]) => ({ column: Number(col), score }))
    .sort(compareCandidateMoves)
    .slice(0, limit);

  return sorted.map((entry, idx) => ({
    column: entry.column,
    score: entry.score,
    rank: idx + 1,
  }));
}
