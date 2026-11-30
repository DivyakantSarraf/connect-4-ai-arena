| Sem: V | Academic Year: 2026-27 |
| :--- | :--- |

# AI LAB / MINI PROJECT SYNOPSIS

**Title:** Connect Four – The AI Arena: Real-Time Adversarial Search, Benchmarking & Tactical Analytics Platform

## Abstract
This project designs and implements an interactive adversarial search and AI benchmarking platform centered on the classic 6×7 Connect Four board game. The system deploys multiple autonomous AI agents on an immutable 2D cellular grid (`6 rows × 7 columns`, 42 cells) to compete against human players or other AI configurations in real time. To evaluate decision-making efficiency, the project implements and compares five distinct algorithmic strategies: **Random** (uniform baseline), **Greedy** (1-ply tactical win/block with configurable blunder rate), **Minimax** (exhaustive depth-limited game tree search), **Alpha-Beta Pruning** (branch-and-bound pruning with move ordering), and **Iterative Deepening** (time-budgeted progressive depth search). Search performance is further accelerated using a deterministic 64-bit SplitMix64 **Zobrist Hashing Transposition Table** (up to 100,000 entries with depth-preferred replacement) and a 69-window sliding heuristic evaluator supporting customizable AI personalities (*Balanced*, *Aggressive*, *Defensive*, and *Custom*). All AI computations execute off the main UI thread via **Web Workers** with instant cancellation support, keeping the 60 Hz React interface responsive. The platform also features an interactive **Player vs AI** mode with on-demand AI Hint overlays, an **AI vs AI Arena** for live head-to-head matches, and an **AI Laboratory** for reproducible multi-configuration benchmarking with warm-up exclusion, rotated repetition ordering, Recharts visualizations, and JSON/CSV report exports.

---

## Description of Modules

1. **Immutable Game Engine & Rules Module (`src/engine/`)**
   Manages the standard 6×7 Connect Four board state using pure, immutable operations (`createBoard`, `dropPiece`, `getValidColumns`, `isBoardFull`). Executes deterministic 4-in-a-row win detection across horizontal, vertical, and both diagonal axes, returning exact winning cell coordinates and game-over states (win or draw).

2. **Adversarial Search & Move Ordering Core Module (`src/ai/strategies/`, `src/ai/move-ordering.ts`, `src/ai/transposition.ts`)**
   Implements five AI search engines: `random`, `greedy`, `minimax`, `alpha-beta`, and `iterative-deepening`. Incorporates center-first static column ordering (`[3, 2, 4, 1, 5, 0, 6]`) combined with dynamic tactical move ordering (prioritizing immediate wins and immediate blocks) and a 64-bit SplitMix64 Zobrist Transposition Table to cache exact, lower-bound, and upper-bound node evaluations across transpositions and iterative deepening depths.

3. **Heuristic Evaluation & Personality Configuration Module (`src/ai/evaluation.ts`, `src/ai/config.ts`, `src/ai/difficulty.ts`)**
   Precomputes all 69 four-cell winning windows on the 6×7 board and scores non-terminal states using weighted threat counts (open 3-in-a-row, open 2-in-a-row, opponent threats) and center/adjacent-center column control. Enforces mathematical terminal dominance (`weights.win - TOTAL_CELLS > maxNonTerminalBound`) and provides calibrated difficulty presets (*Easy*, *Medium*, *Hard*) alongside *Balanced*, *Aggressive*, and *Defensive* AI personalities.

4. **Interactive Arena & Web Worker Advisory Module (`src/ai/ai-worker.ts`, `src/ai/ai-service.ts`, `src/features/`)**
   Executes synchronous AI searches inside a dedicated Web Worker (`AIService`) with Promise-based request tracking and immediate worker termination on cancellation. Powers **Local PvP**, **Player vs AI** (with real-time AI Hint tactical advisor and move-score explanations), and **AI vs AI Arena** (live match playback with step, pause/resume, speed controls, and match JSON export).

5. **AI Laboratory & Benchmarking Analytics Module (`src/features/ai-laboratory/`, `src/ai/benchmark.ts`, `src/lib/export-report.ts`)**
   Provides reproducible, side-by-side benchmarking of 2 to 4 AI configurations on identical board positions (including 6 built-in positions from opening to near-endgame or custom move sequences). Measures nodes explored, nodes pruned, transposition table hits, depth reached, and median execution time with warm-up exclusion and rotated repetition order, visualizing results via interactive Recharts charts and exporting structured JSON/CSV reports.

---

## System Requirement

### Tools to be used
* **Front End tools:** React 19, TypeScript, Tailwind CSS v4, Lucide React, Recharts
* **Back End / Compute tools:** Vite 8, Web Workers API (Off-Main-Thread AI Execution), React Router v7
* **Other tools:** Visual Studio Code, Vitest & React Testing Library (Test Automation Suite), Oxlint

---

## Team Details

| Sr. No | Roll No | Name of Students | Signature |
| :--- | :--- | :--- | :--- |
| 1 | *[Roll No 1]* | *[Student Name 1]* | |
| 2 | *[Roll No 2]* | *[Student Name 2]* | |
