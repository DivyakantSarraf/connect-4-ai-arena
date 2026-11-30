export type Player = 1 | 2;
export type CellState = 0 | Player; // 0 = empty
export type Board = CellState[][]; // board[row][col], row 0 = top, row 5 = bottom

export type GameStatus = 'playing' | 'won' | 'draw';

export interface CellCoord {
  row: number;
  col: number;
}

export interface WinResult {
  winner: Player;
  cells: CellCoord[];
}

export interface GameState {
  board: Board;
  currentPlayer: Player;
  status: GameStatus;
  winner: WinResult | null;
  moveHistory: number[];
  moveCount: number;
}

export interface MoveResult {
  state: GameState;
  row: number;
  column: number;
}
