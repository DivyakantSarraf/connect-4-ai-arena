# Connect Four – The AI Arena: Complete Project Roadmap

This document preserves the complete 9-phase development roadmap recovered from the project's original approved master architecture plan, paired with current implementation status.

> [!NOTE]
> Phases 1–9 reflect the original approved architecture. Phases 6–9 have phase-level scope and deliverables defined in the master plan; detailed sub-milestones (`M6.1`, `M7.1`, `M8.1`, etc.) are authored when each phase begins.

---

## Phase-by-Phase Roadmap

### Phase 1 — Core Game & Local PvP
- **Objective:** Build an immutable 6×7 Connect Four game engine, deterministic rule evaluation, responsive accessible board UI, and local two-player gameplay.
- **Main Features:**
  - 6×7 board with gravity (`row 0` top to `row 5` bottom)
  - 4-direction win detection (horizontal, vertical, rising/falling diagonals) & draw detection
  - Turn management, Restart, Rematch with colour swap
  - Keyboard navigation (Arrow keys, Enter/Space), ARIA grid labels, colour-blind accessible indicators, and route `ErrorBoundary`
- **Planned Milestones:** Core engine (`src/engine/`), game UI components (`src/components/game/`), Local PvP page (`src/features/local-game/`), unit & component tests.
- **Dependencies:** None (foundation).
- **Current Status:** **Complete and approved.**

### Phase 2 — AI Engine
- **Objective:** Implement and verify adversarial search strategies, heuristic evaluation, move ordering, Zobrist transposition caching, and non-blocking Web Worker execution.
- **Main Features:**
  - 5 algorithms: `random`, `greedy` (1-ply win/block + blunder rate), `minimax`, `alpha-beta`, `iterative-deepening`
  - 69-window sliding heuristic evaluation with terminal score dominance and *Balanced*, *Aggressive*, *Defensive*, and *Custom* personalities
  - Center-first + tactical move ordering (`[3, 2, 4, 1, 5, 0, 6]`)
  - 64-bit SplitMix64 Zobrist Transposition Table (100,000 entries, depth-preferred replacement)
  - Web Worker execution (`ai-worker.ts`, `AIService`) with cancellation
  - Algorithm correctness tests (Alpha-Beta vs. Minimax score parity) and transposition benchmarks
- **Planned Milestones:** Engine strategies, heuristic evaluator, transposition table, Web Worker service, correctness & benchmark test suites.
- **Dependencies:** Phase 1 (`src/engine/`).
- **Current Status:** **Complete and approved.**

### Phase 3 — Player vs AI
- **Objective:** Deliver an interactive single-player mode against calibrated AI opponents with live search insights and on-demand hints.
- **Main Features:**
  - Calibrated difficulty presets: **Easy** (Greedy 1-ply, 25% non-critical variation), **Medium** (Alpha-Beta depth 4), **Hard** (Iterative Deepening up to depth 6, 1.5s budget, TT enabled)
  - AI Decision Inspector panel with Level 1 aggregate stats and Level 2 top-3 candidate moves
  - On-demand AI Hint (`HINT_CONFIG`, Space key / button) with stale-hint cancellation
  - Thinking visualization, minimum thinking delay, worker-failure recovery, and rematch starter alternation
- **Planned Milestones:** Difficulty calibration, `useSinglePlayerGame` hook, `AIAnalysisPanel`, `DifficultySelector`, `SinglePlayerPage`, integration tests.
- **Dependencies:** Phase 1, Phase 2.
- **Current Status:** **Complete and approved.**

### Phase 4 — AI Battle & AI Laboratory
- **Objective:** Enable autonomous AI vs AI matches and a reproducible multi-configuration benchmarking laboratory with visual charts and data exports.
- **Main Features:**
  - **AI Battle (`/play/ai-battle`):** Independent P1/P2 AI configuration forms, Start/Pause/Resume/Step lifecycle, speed controls, live stats, rematch starter alternation, match JSON export
  - **AI Laboratory (`/lab`):** Side-by-side benchmarking of 2–4 AI configurations across 6 benchmark presets (`B01`–`B06`) or custom move sequences, warm-up exclusion, rotated repetition ordering, Recharts comparison charts, candidate move breakdowns, and JSON/CSV report exports
- **Planned Milestones:** AI vs AI arena (`src/features/ai-battle/`), benchmark runner (`src/ai/benchmark.ts`), AI Laboratory (`src/features/ai-laboratory/`), report exporter (`src/lib/export-report.ts`), integration tests.
- **Dependencies:** Phase 1, Phase 2.
- **Current Status:** **Complete and approved.**

### Phase 5 — Supabase Integration & Online Multiplayer
- **Objective:** Provide hosted Supabase anonymous authentication, private party-code rooms, real-time synchronization, authoritative server-side move validation, and optional equal-access AI hints.
- **Main Features:**
  - Anonymous Supabase Auth + `profiles` table (`00001_create_profiles.sql`)
  - Multiplayer schema (`game_rooms`, `room_players`, `multiplayer_games`, `game_move_requests`)
  - Non-recursive RLS policies & least-privilege grants
  - 7 authoritative `SECURITY DEFINER` RPCs (`create_room`, `join_room`, `start_game`, `submit_move`, `close_room`, `request_rematch`, `respond_rematch`) with row locking, idempotency, replay consistency, 30-min waiting-room lazy expiry, and rematch starter alternation
  - Real-time subscription client, presence awareness, and multiplayer UI (`src/features/multiplayer/`)
- **Planned Milestones:**
  - `M1`: Supabase Foundation & Anonymous Auth — **Complete**
  - `M2.1`–`M2.3.3`: Database Schema, RLS, Grants & 7 Authoritative RPCs (`00002`–`00007`) — **Implemented & Statically Reviewed** *(not runtime-tested)*
  - `M2.4`: PostgreSQL Integration Testing & Security Audit — **ON HOLD**
  - `M3+`: Realtime Client & Multiplayer UI — **Not Started (On Hold)**
- **Dependencies:** Phase 1, Hosted Supabase Cloud, isolated PostgreSQL/Supabase runtime for M2.4.
- **Current Status:** **Partially implemented and ON HOLD at M2.4.** See [PHASE-5-STATUS.md](phase-5/PHASE-5-STATUS.md).

### Phase 6 — AI Tournament
- **Objective:** Run automated round-robin tournaments among multiple AI configurations with paired starting colours and live standings.
- **Main Features:**
  - Round-robin tournament runner with paired starting colours (each matchup plays two games so both sides go first once; Win = 3 pts, Draw = 1 pt, Loss = 0 pts)
  - Live leaderboard & tournament history
  - Exportable tournament results (JSON/CSV)
- **Planned Milestones:** Phase-level scope defined (`src/features/tournament/`); sub-milestones to be detailed when Phase 6 begins.
- **Dependencies:** Phase 1, Phase 2, Phase 4 benchmark/export patterns. *(Does not require Phase 5 multiplayer.)*
- **Current Status:** **Planned; implementation not started.**

### Phase 7 — Match History & Replay
- **Objective:** Persist completed matches and enable move-by-move replay with VCR controls and interactive "what-if" branch exploration.
- **Main Features:**
  - Match history persistence & Win Rate Dashboard
  - VCR replay controls (play, pause, step forward/back, jump to move)
  - Interactive **What-If Analysis** branches (rewind to any move, play alternative moves manually or with AI, and return to original line)
- **Planned Milestones:** Phase-level scope defined (`src/features/history/`); sub-milestones to be detailed when Phase 7 begins.
- **Dependencies:** Phase 1, Phase 2 (for AI continuation in what-if branches). *(Optional integration with Phase 5 for online match persistence; local history works independently.)*
- **Current Status:** **Planned; implementation not started.**

### Phase 8 — Educational Mode ("Learn AI")
- **Objective:** Teach Connect Four adversarial search concepts interactively through structured lessons, a bounded game tree explorer, step-by-step algorithm walkthroughs, and quizzes.
- **Main Features:**
  - Structured explanations & interactive examples for Minimax, Alpha-Beta Pruning, and heuristic evaluation
  - **Step-by-Step AI Algorithm Execution Mode:** Generator or callback-trace execution yielding node visits, alpha/beta updates, pruning decisions, and backtracking in slow motion
  - **Level 3 Sampled Search Tree Visualization:** Bounded subtree capture (`maxNodes` 500–2000, `maxDepth` 3–4, `principal_variation` and `full_breadth_limited_depth` modes) rendered as an interactive SVG tree diagram with alpha/beta bounds, scores, and faded pruned stubs (`captureCallback` adds zero overhead when disabled)
  - Interactive quizzes testing adversarial search and pruning reasoning
- **Planned Milestones:** Phase-level scope defined (`src/features/education/`); sub-milestones (`M8.1`–`M8.4`) to be approved before implementation.
- **Dependencies:** Phase 1 (`src/engine/`), Phase 2 (`src/ai/`). **Zero dependency on Phase 5, 6, or 7.**
- **Current Status:** **Planned; original scope recovered; implementation not started.**

### Phase 9 — Polish & Deployment
- **Objective:** Finalize end-to-end quality, responsiveness, accessibility, performance, documentation, and production deployment.
- **Main Features:**
  - Full test coverage review & E2E verification
  - Mobile/tablet/desktop responsive & accessibility audit
  - Bundle/performance optimization, documentation, and production deployment
- **Planned Milestones:** Phase-level scope defined; sub-milestones to be detailed after core feature phases.
- **Dependencies:** All active feature phases.
- **Current Status:** **Planned; implementation not started.**

### Future Scope (Post-Phase 8 / Phase 10+)
- **Daily AI Challenge** *(Optional, Post-Phase 8)*: Deterministic date-seeded daily puzzle from a curated 30+ position bank.
- **Monte Carlo Tree Search (MCTS)** *(Optional, Phase 10+)*: Stochastic playout search comparison against deterministic Minimax/Alpha-Beta.
