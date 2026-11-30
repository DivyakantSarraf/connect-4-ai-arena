import { BOARD_COLS, BOARD_ROWS } from '../lib/constants';
import type { Board, Player } from '../types/game';

export type TTBound = 'EXACT' | 'LOWERBOUND' | 'UPPERBOUND';

export interface TTEntry {
  key: bigint;
  depth: number;
  flag: TTBound;
  score: number;
  bestMove: number;
}

/**
 * SplitMix64 PRNG for deterministic 64-bit BigInt Zobrist key generation.
 */
function createSplitMix64(seed: bigint): () => bigint {
  let state = seed & 0xffff_ffff_ffff_ffffn;
  return () => {
    state = (state + 0x9e37_79b9_7f4a_7c15n) & 0xffff_ffff_ffff_ffffn;
    let z = state;
    z = ((z ^ (z >> 30n)) * 0xbf58_476d_1ce4_e5b9n) & 0xffff_ffff_ffff_ffffn;
    z = ((z ^ (z >> 27n)) * 0x94d0_49bb_1331_11ebn) & 0xffff_ffff_ffff_ffffn;
    return (z ^ (z >> 31n)) & 0xffff_ffff_ffff_ffffn;
  };
}

const nextZobristKey = createSplitMix64(0x243f_6a88_85a3_08d3n);

/**
 * Deterministic 64-bit Zobrist keys for [row][col][playerIndex (0 or 1)].
 * Covers all 42 board positions for both players (84 keys).
 */
export const ZOBRIST_PIECE_KEYS: ReadonlyArray<
  ReadonlyArray<readonly [bigint, bigint]>
> = Array.from({ length: BOARD_ROWS }, () =>
  Array.from({ length: BOARD_COLS }, () => [nextZobristKey(), nextZobristKey()] as const)
);

/** Zobrist key XORed into the hash when it is Player 2's turn to move. */
export const ZOBRIST_SIDE_TO_MOVE_KEY: bigint = nextZobristKey();

/**
 * Computes the full 64-bit Zobrist hash for a board position and side to move.
 */
export function computeZobristHash(board: Board, currentPlayer: Player): bigint {
  let hash = currentPlayer === 2 ? ZOBRIST_SIDE_TO_MOVE_KEY : 0n;

  for (let row = 0; row < BOARD_ROWS; row++) {
    for (let col = 0; col < BOARD_COLS; col++) {
      const cell = board[row][col];
      if (cell !== 0) {
        hash ^= ZOBRIST_PIECE_KEYS[row][col][cell - 1];
      }
    }
  }

  return hash;
}

/**
 * Incrementally updates a Zobrist hash after placing `player`'s piece at `(row, col)`
 * and toggling the side to move.
 */
export function updateZobristHash(
  hash: bigint,
  row: number,
  col: number,
  player: Player
): bigint {
  return hash ^ ZOBRIST_PIECE_KEYS[row][col][player - 1] ^ ZOBRIST_SIDE_TO_MOVE_KEY;
}

/**
 * Normalizes a terminal mate-distance score before storing in the Transposition Table
 * so scores remain valid regardless of the ply at which a position is reached.
 */
export function normalizeScoreForTT(
  score: number,
  ply: number,
  winThreshold: number
): number {
  if (score >= winThreshold) return score + ply;
  if (score <= -winThreshold) return score - ply;
  return score;
}

/**
 * Restores a ply-adjusted terminal score upon Transposition Table lookup.
 */
export function denormalizeScoreFromTT(
  score: number,
  ply: number,
  winThreshold: number
): number {
  if (score >= winThreshold) return score - ply;
  if (score <= -winThreshold) return score + ply;
  return score;
}

/**
 * Bounded Transposition Table for Connect Four Alpha-Beta search.
 *
 * Replacement policy:
 * - On key collision: depth-preferred replacement (replaces if `entry.depth >= existing.depth`).
 * - At maximum capacity (`maxEntries`, default 100,000): evicts the oldest inserted key (FIFO)
 *   before inserting the new entry.
 */
export class TranspositionTable {
  private readonly table = new Map<bigint, TTEntry>();
  readonly maxEntries: number;

  constructor(maxEntries = 100_000) {
    if (!Number.isInteger(maxEntries) || maxEntries < 1) {
      throw new Error(`maxEntries must be a positive integer, received ${maxEntries}`);
    }
    this.maxEntries = maxEntries;
  }

  get(key: bigint): TTEntry | undefined {
    return this.table.get(key);
  }

  set(entry: TTEntry): void {
    const existing = this.table.get(entry.key);
    if (existing !== undefined) {
      if (entry.depth >= existing.depth) {
        this.table.set(entry.key, entry);
      }
      return;
    }

    if (this.table.size >= this.maxEntries) {
      const oldestKey = this.table.keys().next().value;
      if (oldestKey !== undefined) {
        this.table.delete(oldestKey);
      }
    }

    this.table.set(entry.key, entry);
  }

  clear(): void {
    this.table.clear();
  }

  get size(): number {
    return this.table.size;
  }
}
