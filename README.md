# Connect Four – The AI Arena

**Real-Time Adversarial Search, Benchmarking & Tactical Analytics Platform**

Connect Four – The AI Arena is an interactive React + TypeScript web application built around the classic 6×7 Connect Four board. It combines an immutable game engine, five adversarial search AI strategies running off the main thread in Web Workers, an AI Laboratory for reproducible benchmarking, and a staged (currently paused) Supabase online multiplayer backend.

---

## Table of Contents
1. [Project Objectives & Vision](#1-project-objectives--vision)
2. [Major Features](#2-major-features)
3. [Technology Stack](#3-technology-stack)
4. [Project Architecture](#4-project-architecture)
5. [AI Algorithms & Difficulty Levels](#5-ai-algorithms--difficulty-levels)
6. [Game Modes](#6-game-modes)
7. [AI Laboratory & Benchmarking](#7-ai-laboratory--benchmarking)
8. [Educational Mode – Phase 8 Planned Scope](#8-educational-mode--phase-8-planned-scope)
9. [Supabase & Multiplayer Architecture](#9-supabase--multiplayer-architecture)
10. [Project Directory Structure](#10-project-directory-structure)
11. [Installation & Setup](#11-installation--setup)
12. [Environment Configuration](#12-environment-configuration)
13. [Development Commands](#13-development-commands)
14. [Testing Instructions](#14-testing-instructions)
15. [Original Complete Development Roadmap](#15-original-complete-development-roadmap)
16. [Current Implementation Status by Phase](#16-current-implementation-status-by-phase)
17. [Known Limitations & Paused Work](#17-known-limitations--paused-work)
18. [Future Development Plans](#18-future-development-plans)
19. [Contribution & Development Guidelines](#19-contribution--development-guidelines)

---

## 1. Project Objectives & Vision

- **Pure, Deterministic Game Core:** Enforce Connect Four rules through an immutable 6×7 engine with zero UI coupling.
- **Transparent Adversarial Search:** Expose real search telemetry (nodes explored, Alpha-Beta cutoffs, transposition table hits, depth reached, median timing, and candidate move scores) rather than treating the AI as a black box.
- **Reproducible Experimentation:** Benchmark multiple AI algorithms, depths, and heuristic personalities side-by-side under controlled warm-up and repetition protocols.
- **Interactive Learning:** Evolve into an educational platform (Phase 8) where learners can step through Minimax and Alpha-Beta search trees node by node.

---

## 2. Major Features

- **Immutable 6×7 Connect Four Engine (`src/engine/`)** with 4-direction win detection, draw detection, keyboard navigation, and colour-blind accessible UI.
- **5 AI Search Strategies (`src/ai/`)**: Random, Greedy, Minimax, Alpha-Beta Pruning, and Iterative Deepening with a 64-bit SplitMix64 Zobrist Transposition Table.
- **Off-Main-Thread Web Worker Execution (`src/ai/ai-worker.ts`)** with request tracking and instant cancellation.
- **4 Playable & Analytical Routes:** Home (`/`), Local PvP (`/play/local`), Player vs AI (`/play/ai`), AI vs AI Battle (`/play/ai-battle`), and AI Laboratory (`/lab`).
- **Supabase Anonymous Auth & Profile Foundation (`src/features/auth/`, `00001_create_profiles.sql`)** plus staged multiplayer schema, RLS, and RPC migrations (`00002`–`00007`, currently on hold at M2.4).

---

## 3. Technology Stack

- **Frontend:** React 19, TypeScript, React Router v7, Tailwind CSS v4 (`@tailwindcss/vite`), Lucide React, Recharts
- **Compute / Concurrency:** Web Workers API (`AIService`), Vite 8
- **Backend / Auth (Phase 5 Foundation):** `@supabase/supabase-js`, `@supabase/server`, PostgreSQL migrations (`supabase/migrations/`)
- **Testing & Quality:** Vitest 5, React Testing Library, `@testing-library/jest-dom`, `jsdom`, Oxlint

---

## 4. Project Architecture

- **Engine Layer (`src/engine/`):** Pure functions (`createBoard`, `dropPiece`, `getValidColumns`, `isBoardFull`, `createGame`, `makeMove`, `checkWinner`, `getGameStatus`).
- **AI Layer (`src/ai/`):** Unified strategy interface (`select-move.ts`), 69-window evaluator (`evaluation.ts`), center-first + tactical move ordering (`move-ordering.ts`), Zobrist Transposition Table (`transposition.ts`), benchmark runner (`benchmark.ts`), and Web Worker wrapper (`ai-service.ts`).
- **Feature Routes (`src/features/`):** Route-scoped state and UI wrapped in `ErrorBoundary` components (`src/router.tsx`).
- **Auth Layer (`src/features/auth/`):** `AuthProvider` and `createAuthService` with lazy anonymous sign-in and safe fallback when Supabase environment variables are unconfigured.

---

## 5. AI Algorithms & Difficulty Levels

### Implemented Strategies
1. **Random (`random`):** Uniform random selection among legal columns.
2. **Greedy (`greedy`):** 1-ply tactical win/block detection with configurable `blunderRate`.
3. **Minimax (`minimax`):** Exhaustive depth-limited search.
4. **Alpha-Beta Pruning (`alpha-beta`):** Branch-and-bound pruning with static center-first `[3, 2, 4, 1, 5, 0, 6]` and tactical move ordering.
5. **Iterative Deepening (`iterative-deepening`):** Time-budgeted progressive depth search backed by a 100,000-entry 64-bit Zobrist Transposition Table.

### Heuristic Personalities (`src/ai/config.ts`)
- **Balanced**, **Aggressive**, **Defensive**, and **Custom** weights across all 69 four-cell board windows, enforcing mathematical terminal score dominance (`weights.win - TOTAL_CELLS > maxNonTerminalBound`).

### Calibrated Difficulty Presets (`src/ai/difficulty.ts`)
- **Easy:** Greedy (1-ply), move ordering enabled, `0.25` non-critical blunder rate.
- **Medium:** Alpha-Beta (depth 4), move ordering enabled, deterministic.
- **Hard:** Iterative Deepening (up to depth 6, `1500ms` budget), move ordering and transposition table enabled.
- **AI Hint (`HINT_CONFIG`):** Alpha-Beta (depth 4) executed on demand via Space key or button.

---

## 6. Game Modes

- **Local PvP (`/play/local`):** Two-player local pass-and-play with win/draw detection, restart, and rematch with colour swap.
- **Player vs AI (`/play/ai`):** Single-player against Easy/Medium/Hard AI with AI Decision Inspector (stats + top-3 candidate moves), minimum thinking delay, on-demand hints, worker failure recovery, and rematch starter alternation.
- **AI vs AI Battle (`/play/ai-battle`):** Autonomous head-to-head matches between two independently configured AIs with Start, Pause, Resume, Step, speed controls, live stats, and match JSON export.

---

## 7. AI Laboratory & Benchmarking

- **Route:** `/lab` (lazy-loaded via `LazyLaboratoryPage.tsx`).
- **Capabilities (`src/ai/benchmark.ts`, `src/features/ai-laboratory/`):**
  - Compare 2 to 4 AI configurations side by side.
  - Evaluate across 6 built-in benchmark positions (`B01`–`B06`, from empty opening to near-endgame) or custom interactive/move-sequence positions.
  - Warm-up exclusion and rotated repetition ordering for fair median timing.
  - Interactive Recharts visualizations (execution time, nodes explored, pruning efficiency with N/A handling), candidate move breakdowns, and JSON/CSV report exports (`src/lib/export-report.ts`).

---

## 8. Educational Mode – Phase 8 Planned Scope

*Status: Planned (original scope recovered; implementation not yet started).*

- **Target Module:** `src/features/education/` ("Learn AI")
- **Planned Capabilities:**
  - Interactive lessons & examples for Minimax, Alpha-Beta Pruning, and heuristic evaluation.
  - **Step-by-Step AI Execution Mode:** Node-by-node walkthrough of search expansion, alpha/beta bound updates, pruning cutoffs, and backtracking.
  - **Level 3 Sampled Search Tree Visualization:** Bounded subtree capture (`SearchTreeCaptureConfig`: `maxNodes` 500–2000, `maxDepth` 3–4, `principal_variation` and `full_breadth_limited_depth` modes) rendered as an interactive SVG tree diagram with zero overhead when capture is disabled.
  - Interactive quizzes on adversarial search concepts.

---

## 9. Supabase & Multiplayer Architecture

- **M1 (Active Foundation):**
  - `src/lib/supabase.ts`: Singleton client validating `VITE_SUPABASE_URL` (HTTPS) and `VITE_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_*`), returning `null` if unconfigured so local modes always work.
  - `src/features/auth/`: Anonymous sign-in (`signInAnonymously()`), session restoration, and display-name management (`2–24` chars).
  - `supabase/migrations/00001_create_profiles.sql`: `public.profiles` table, signup trigger, `updated_at` trigger, and own-row RLS policies.
- **M2 (Staged SQL Migrations `00002`–`00007` — Statically Reviewed, Not Runtime-Tested):**
  - `00002_create_multiplayer_tables.sql`: `private` validation helpers (`is_valid_board`, `is_valid_move_history`, `count_board_pieces`, `is_valid_winning_cells` rejecting fractional/duplicate values), `game_rooms` (31-char `A-HJKMNP-Z2-9` party codes, composite FK `(current_game_id, id)`), `room_players` (fixed seats 1 & 2), `multiplayer_games`, and `game_move_requests` (scoped idempotency ledger).
  - `00003_enable_rls_and_grants.sql`: Non-recursive `SECURITY DEFINER` helpers (`private.is_room_member`, `private.is_room_peer`), read-only member RLS, `profiles_select_room_peer`, and zero direct client writes.
  - `00004_create_room_rpcs.sql` – `00007_close_and_rematch_rpcs.sql`: Authoritative `SECURITY DEFINER` RPCs (`create_room`, `join_room`, `start_game`, `submit_move` with full replay-consistency validation, `close_room`, `request_rematch`, `respond_rematch`) using `game_rooms → multiplayer_games → room_players` lock ordering.

> [!WARNING]
> Online multiplayer is **not** production-ready. Migrations `00002`–`00007` have not been executed or runtime-tested against PostgreSQL/hosted Supabase (Phase 5 is on hold at M2.4).

---

## 10. Project Directory Structure

```text
connect-four-ai-arena/
├── docs/
│   ├── Connect_Four_AI_Arena_Slides.html
│   ├── Connect_Four_AI_Arena_Synopsis.md
│   ├── PROJECT-ROADMAP.md
│   ├── PROJECT-STATUS.md
│   └── phase-5/
│       └── PHASE-5-STATUS.md
├── src/
│   ├── ai/                  # AI strategies, evaluator, Zobrist TT, benchmark, worker
│   ├── assets/              # Static assets
│   ├── components/          # Reusable UI, layout, game board, and AI config components
│   ├── engine/              # Pure 6x7 Connect Four board, game state, and rules
│   ├── features/
│   │   ├── ai-battle/       # Phase 4: AI vs AI Arena
│   │   ├── ai-laboratory/   # Phase 4: Algorithm Comparison Lab
│   │   ├── auth/            # Phase 5 M1: Anonymous auth & profile management
│   │   ├── home/            # Landing page
│   │   ├── local-game/      # Phase 1: Local PvP
│   │   └── single-player/   # Phase 3: Player vs AI
│   ├── hooks/               # GameContext & state hooks
│   ├── lib/                 # Constants, Supabase client, report exporter, utilities
│   ├── styles/              # Tailwind CSS v4 globals & theme tokens
│   └── types/               # TypeScript interfaces (game, ai, auth)
├── supabase/
│   └── migrations/          # 00001 (applied M1) through 00007 (staged M2)
├── .env.example             # Safe placeholder env template
├── .gitignore
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── vitest.config.ts
```

---

## 11. Installation & Setup

```bash
git clone <your-private-repo-url>
cd connect-four-ai-arena
npm install
```

---

## 12. Environment Configuration

Local game modes (Phases 1–4) require **no** environment variables. To enable the Phase 5 M1 Supabase client locally, copy `.env.example` to `.env.local` and fill in your project values:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key_here
```

Never commit `.env.local` or real credentials.

---

## 13. Development Commands

- `npm run dev` — Start Vite development server
- `npx tsc -b` — Run TypeScript project build/typecheck
- `npm run lint` — Run Oxlint across the codebase
- `npm run build` — Run TypeScript check + Vite production bundle

---

## 14. Testing Instructions

- `npm test` — Run the full Vitest suite once (`vitest run`)
- `npm run test:watch` — Run Vitest in watch mode

Current verified client suite: **25 test files, 210 tests passing**.

---

## 15. Original Complete Development Roadmap

Authoritative source: [docs/PROJECT-ROADMAP.md](docs/PROJECT-ROADMAP.md).

| Phase | Original Title | Objective | Main Features | Planned Milestones | Dependencies | Current Status |
|---|---|---|---|---|---|---|
| **1** | Core Game & Local PvP | Immutable 6×7 engine, rules, responsive accessible UI, local PvP | 6×7 board, H/V/D win & draw, restart/rematch, keyboard & ARIA accessibility | Engine, board UI, Local PvP page, unit/UI tests | None | **Complete** |
| **2** | AI Engine | Adversarial search engines, evaluation, TT, and Web Worker | Random, Greedy, Minimax, Alpha-Beta, Iterative Deepening, Zobrist TT, move ordering, worker | Strategies, evaluator, TT, worker service, correctness & benchmark tests | Phase 1 | **Complete** |
| **3** | Player vs AI | Single-player mode with calibrated AI and live insights | Easy/Med/Hard presets, AI Decision Inspector, top-3 moves, AI hints | Difficulty presets, `useSinglePlayerGame`, `AIAnalysisPanel`, tests | Phase 1, 2 | **Complete** |
| **4** | AI Battle & AI Laboratory | Autonomous AI matches & reproducible benchmarking lab | AI vs AI (pause/step/speed/export), Lab (2–4 configs, presets, Recharts, JSON/CSV) | AI Battle, benchmark runner, AI Lab, export utilities, tests | Phase 1, 2 | **Complete** |
| **5** | Supabase Integration & Online Multiplayer | Anonymous auth, rooms, realtime sync, authoritative RPCs | Anonymous auth, `profiles`, party codes, RLS, 7 RPCs, realtime UI | M1 (Auth), M2.1–M2.3 (Schema/RLS/RPCs), M2.4 (PG Audit), M3+ (UI) | Phase 1, Hosted Supabase / PG runtime | **Partially implemented & ON HOLD at M2.4** |
| **6** | AI Tournament | Automated round-robin AI tournaments | Paired starting colours, live standings/leaderboard, JSON/CSV exports | Phase-level scope defined; sub-milestones authored at phase start | Phase 1, 2, 4 | **Planned — Not Started** |
| **7** | Match History & Replay | Match persistence, VCR replay, and what-if branching | Match history, Win Rate Dashboard, VCR controls, What-If branch exploration | Phase-level scope defined; sub-milestones authored at phase start | Phase 1, 2 *(Phase 5 optional)* | **Planned — Not Started** |
| **8** | Educational Mode ("Learn AI") | Interactive adversarial search learning platform | Minimax/Alpha-Beta lessons, step-by-step execution, Level 3 SVG search tree, quizzes | Phase-level scope defined; sub-milestones (`M8.1`–`M8.4`) authored at phase start | Phase 1, 2 | **Planned — Original scope recovered; Not Started** |
| **9** | Polish & Deployment | Final QA, responsiveness, accessibility, and deployment | Full test audit, responsive/a11y polish, performance tuning, deployment | Phase-level scope defined; sub-milestones authored at phase start | Active feature phases | **Planned — Not Started** |

---

## 16. Current Implementation Status by Phase

Authoritative source: [docs/PROJECT-STATUS.md](docs/PROJECT-STATUS.md).

- **Phase 1 – Core Game & Local PvP:** Complete.
- **Phase 2 – AI Engine:** Complete.
- **Phase 3 – Player vs AI:** Complete.
- **Phase 4 – AI Battle & AI Laboratory:** Complete.
- **Phase 5 – Supabase Integration & Online Multiplayer:** Partially implemented and **ON HOLD at M2.4**.
  - M1 (anonymous auth & `profiles`) is complete and verified.
  - Migrations `00002`–`00007` (schema, RLS, grants, and 7 authoritative RPCs) have passed static review but have **not** completed PostgreSQL runtime integration, concurrency, or security testing.
- **Phase 6 – AI Tournament:** Planned; not started.
- **Phase 7 – Match History & Replay:** Planned; not started.
- **Phase 8 – Educational Mode:** Planned; original scope recovered; implementation not started.
- **Phase 9 – Polish & Deployment:** Planned; not started.

---

## 17. Known Limitations & Paused Work

- **Phase 5 M2.4 Hold:** Local PostgreSQL, Docker, and Supabase CLI are not installed in the current environment, and hosted SQL execution has not been authorized for M2.4 tests. Resuming Phase 5 requires either a local PostgreSQL/Docker/Supabase CLI environment or explicit authorization against a dedicated Supabase test project/branch.
- **Multiplayer Not Production-Ready:** Do not deploy or rely on multiplayer RPCs until M2.4 runtime verification passes.

---

## 18. Future Development Plans

- **Immediate Next Focus:** Phase 8 — Educational Mode ("Learn AI") (`src/features/education/`), which is 100% client-side and independent of Phase 5.
- **Post-Phase 8 / Optional:** Daily AI Challenge (curated 30+ position puzzle bank) and Monte Carlo Tree Search (MCTS) comparison mode.

---

## 19. Contribution & Development Guidelines

- Keep `src/engine/` pure and immutable; mirror rules without breaking parity.
- Run `npx tsc -b`, `npm run lint`, `npm test`, and `npm run build` before committing changes.
- Never commit `.env.local`, API keys, service-role keys, or credentials.
- Preserve migrations `00001`–`00007` and coordinate any database changes through forward-only migrations after M2.4 verification.
