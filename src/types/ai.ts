import type { Board, Player } from './game';

export type AIAlgorithm =
  | 'random'
  | 'greedy'
  | 'minimax'
  | 'alpha-beta'
  | 'iterative-deepening';

export type AIPersonality = 'balanced' | 'aggressive' | 'defensive' | 'custom';

export interface EvaluationWeights {
  win: number;
  threeInRowOpen: number;
  twoInRowOpen: number;
  opponentThreeOpen: number;
  opponentTwoOpen: number;
  centerColumn: number;
  adjacentCenter: number;
}

export interface AIConfig {
  algorithm: AIAlgorithm;
  maxDepth: number;
  moveOrdering: boolean;
  timeLimitMs?: number;
  weights: EvaluationWeights;
  personality?: AIPersonality;
  blunderRate?: number;
  seed?: number;
  useTranspositionTable?: boolean;
}

export interface CandidateMove {
  column: number;
  score: number;
  rank: number;
}

export interface AIStats {
  nodesExplored: number;
  nodesPruned: number;
  depthReached: number;
  executionTimeMs: number;
  evaluationScore: number;
  moveScores: Record<number, number>;
  topMoves: CandidateMove[];
  transpositionHits?: number;
}

export interface AIResult {
  column: number;
  score: number;
  stats: AIStats;
  explanation: string;
}

export interface AIRequest {
  requestId: string;
  board: Board;
  player: Player;
  config: AIConfig;
}

export type AIResponse =
  | { requestId: string; ok: true; result: AIResult }
  | { requestId: string; ok: false; error: string };

/** Error thrown when an AIConfig fails validation. */
export class AIConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AIConfigError';
  }
}

/** Error thrown when a pending Web Worker AI request is cancelled. */
export class AICancelledError extends Error {
  constructor(message = 'AI search request was cancelled') {
    super(message);
    this.name = 'AICancelledError';
  }
}

/** Error thrown when AI move selection is requested on a finished or full board. */
export class AITerminalBoardError extends Error {
  constructor(message = 'Cannot select an AI move on a terminal or full board') {
    super(message);
    this.name = 'AITerminalBoardError';
  }
}
