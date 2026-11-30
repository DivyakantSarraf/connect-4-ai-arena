# Connect Four – The AI Arena: Architecture Decisions Record

> **Scope:** Architectural decisions recovered from `architecture-review.md`, `final-architecture-plan.md`, `phase2-ai-engine-plan.md`, `phase3-player-vs-ai-plan.md`, `phase4-ai-battle-and-lab-plan.md`, `docs/phase-5/PHASE-5-STATUS.md`, and `supabase/migrations/00001..00007`. Unapproved recommendations from earlier reviews are explicitly labeled as **Recommendation (Not Approved / Superseded)**.

---

## 1. Technology Stack & Tooling

- **Frontend:** React 19 + TypeScript + Vite 8 + React Router v7 (`createBrowserRouter`), Lucide React icons.
- **Styling:** **Tailwind CSS v4** configured CSS-first via `@theme` in `src/styles/globals.css` and `@tailwindcss/vite` in `vite.config.ts` — **no `tailwind.config.ts`** (`final-architecture-plan.md` §6, §17.1).
- **State Management:** Scoped **React Context + `useReducer`** (`GameProvider`) mounted per game-mode route rather than a single global game store, preventing cross-mode state pollution (`LocalGamePage`, `SinglePlayerPage`, `AIBattlePage` each mount an isolated `<GameProvider>`).
- **Testing & Linting:** Vitest + React Testing Library (`jsdom`) + Oxlint (`react`, `typescript`, `oxc`). Coverage is used as a quality indicator rather than a blind numeric gate (`final-architecture-plan.md` §7).
- **Code Splitting:** Heavy analytics dependencies (`recharts` + `LaboratoryPage`) are code-split via `React.lazy()` + `<Suspense>` (`LazyLaboratoryPage.tsx`) so initial routes (`/`, `/play/local`, `/play/ai`, `/play/ai-battle`) do not download charting code.

---

## 2. Game Engine Boundary

- `src/engine/` (`board.ts`, `rules.ts`, `game.ts`) is a pure, immutable, zero-dependency TypeScript module.
- `makeMove` and `dropPiece` never mutate input boards; they return cloned boards/states. This guarantees Web Worker safety, deterministic replay, and conflict-free AI tree search (`architecture-review.md` §2.1 P2).

---

## 3. AI & Web Worker Architecture

- **Off-Main-Thread Execution:** All interactive AI searches execute inside a dedicated Web Worker (`src/ai/ai-worker.ts`) wrapped by `AIService` (`src/ai/ai-service.ts`).
- **Terminate-and-Recreate Cancellation:** Because synchronous Minimax/Alpha-Beta search blocks a Worker's event loop, `AIService.cancel()` / `cancelAll()` terminates the active Worker immediately, rejects pending promises with `AICancelledError`, and lazily spawns a fresh Worker on the next request.
- **Shared Synchronous Entrypoint:** `selectAIMove(board, player, config)` (`src/ai/select-move.ts`) has zero React/DOM dependencies so the same code runs in the Web Worker and in deterministic Vitest unit tests.
- **Concurrency & Race Safety (Phases 3–4):**
  - `gameEpochRef` / `matchEpochRef` / `experimentEpochRef` reject stale async responses after restarts, resets, or cancellations.
  - `inFlightTurnKeyRef` prevents duplicate submissions under React `<StrictMode>` double-invocation.
  - In Player vs AI, `hintService` is isolated from `moveService` with its own `hintEpochRef`.
  - In AI Battle, pausing mid-search allows the current Worker search to finish into `heldResult` without applying the move until `Resume` or `Step`.

---

## 4. Search Algorithms, Evaluation & Transposition Table

- **Single Algorithm Selector:** `AIConfig.algorithm` (`'random' | 'greedy' | 'minimax' | 'alpha-beta' | 'iterative-deepening'`) replaces any redundant boolean flags (`phase2-ai-engine-plan.md` §2).
- **Heuristic Evaluation (`src/ai/evaluation.ts`):**
  - Precomputes all 69 four-cell windows on the 6×7 board.
  - Perspective-relative scoring from the root maximizing player's viewpoint (`eval(board, rootPlayer)`).
  - Mathematical **terminal dominance** enforced in `validateAIConfig()`: `weights.win - TOTAL_CELLS > computeMaxNonTerminalBound(weights)` so forced wins/losses always outweigh heuristic accumulations.
  - Mate-distance bonus/penalty (`±(win - ply)`) prefers faster wins and slower losses.
- **Move Ordering (`src/ai/move-ordering.ts`):** Static center-first `[3, 2, 4, 1, 5, 0, 6]` combined with dynamic tactical priority (immediate wins > immediate blocks).
- **Zobrist Hashing & Transposition Table (`src/ai/transposition.ts`):**
  - Deterministic 64-bit `BigInt` SplitMix64 Zobrist keys for all 42 cells × 2 players + side-to-move key.
  - Bounded TT (`100,000` max entries, depth-preferred replacement) storing `EXACT`, `LOWERBOUND`, and `UPPERBOUND` entries with mate-distance normalization.
  - Configurable via `useTranspositionTable` (kept off by default in non-TT baseline comparisons; enabled for Hard difficulty).
- **Depth Caps in UI (`AIConfigForm`):** Plain `minimax` capped at `1–5` to prevent exponential browser freezes; `alpha-beta` and `iterative-deepening` capped at `1–8`.

---

## 5. AI Difficulty Calibration

- **Easy (`greedy`, `blunderRate: 0.25`):** Always takes immediate winning moves and blocks immediate opponent threats; blunders occur only among safe non-terminal alternatives (`final-architecture-plan.md` §4).
- **Medium (`alpha-beta`, depth `4`, move ordering on, TT off):** Deterministic tactical mid-depth search.
- **Hard (`iterative-deepening`, target depth `6`, `1500ms` budget, move ordering on, TT on):** Calibrated against `BENCHMARK_POSITIONS` (`B01–B06`), achieving depth 6 within the `1500ms` budget with `0/6` timeouts (`phase3-player-vs-ai-plan.md` §2).

---

## 6. Benchmarking, Metric Integrity & Educational Visualization

- **Benchmarking Protocol (Phase 4 M3):**
  - Every configuration receives independent `cloneBoard(board)` copies.
  - Configurable repetitions (`1, 3, 5, 10`, default `3`) preceded by `1` discarded warm-up run per config.
  - Execution order rotates across repetitions (`(j + r - 1) % k`) and records stable configuration IDs (`C1`, `C2`, ...) in `warmupOrder` and `repetitionOrders`.
  - Retains full per-run `IndividualRunMetrics`; for even repetitions (e.g., `10`), `medianTimeMs` is the mathematical average of the two middle sorted runs while summary metrics/candidates come from the **upper-middle run** (`sorted[Math.floor(n / 2)]`), explicitly labeled `'upper-middle'` (`representativeRunType`).
- **Metric Integrity (`N/A` vs `0`):** Inapplicable metrics (e.g., `nodesPruned` for Random/Greedy/Minimax, `depthReached` for Random, `transpositionHits` when TT is disabled) are stored as `null` and rendered/exported as `N/A`, never conflated with genuine `0` and never plotted as `0` in Recharts.
- **Three-Level Search Capture (Phases 2–3 & 8):**
  - Level 1: Aggregate `AIStats` (always captured).
  - Level 2: Root-level `moveScores` / `topMoves` (always captured).
  - Level 3 (Phase 8 Educational Mode): Callback-based bounded subtree capture (`maxNodes: 500–2000`, `maxDepth: 3–4`, `principal_variation` or `full_breadth_limited_depth`) with zero overhead when disabled (`final-architecture-plan.md` §12).

---

## 7. Supabase Architecture, Security & Multiplayer Authority (Phase 5)

- **Supabase Evolution (Master Plan vs Implemented Migrations):**
  - *Original Master Plan (`final-architecture-plan.md` §2–§3):* Single `game_rooms` table with inline `board_state` JSONB and a single `make_move` RPC.
  - *Approved Implemented Phase 5 SQL (`supabase/migrations/00001..00007`):* Evolved into a normalized 5-table + `private` schema design:
    1. `public.profiles` (`id` FK → `auth.users(id)` ON DELETE CASCADE, auto-populated by `handle_new_user` trigger).
    2. `public.game_rooms` (room code `^CF-[A-Z0-9]{5}$`, status, 30-min lazy waiting expiry, rematch linkage).
    3. `public.room_players` (seat assignments, uniqueness constraints).
    4. `public.multiplayer_games` (authoritative `board_state`, `moves`, `winning_cells`, `current_turn`, `version`).
    5. `public.game_move_requests` (idempotency log keyed by `request_id`).
- **Database Security & RLS (`00003_enable_rls_and_grants.sql`):**
  - Non-recursive `private.is_room_member(uuid)` and `private.is_room_peer(uuid)` helpers owned by `postgres` (`SECURITY DEFINER`, `SET search_path = ''`).
  - RLS enabled on all multiplayer tables; `anon` denied; `authenticated` granted `SELECT`-only on `game_rooms`, `room_players`, `multiplayer_games`, and room-peer `profiles`; `game_move_requests` has zero client-facing policies/grants.
  - Direct client `INSERT`/`UPDATE`/`DELETE` on multiplayer tables is revoked — all mutations go through `SECURITY DEFINER` RPCs (`create_room`, `join_room`, `start_game`, `submit_move`, `close_room`, `request_rematch`, `respond_rematch`).
- **Multiplayer Game Authority:**
  - Caller identity is always derived from `auth.uid()` (never trusted from client payloads).
  - `submit_move` acquires a row lock (`SELECT ... FOR UPDATE`), validates turn/column/replay consistency, evaluates 4-direction wins/draws server-side, increments `version`, and supports idempotent retries via `game_move_requests`.
- **Reconnection Policy (`final-architecture-plan.md` §9):** Generous multi-stage reconnection (0–15s silent buffer, 15–90s countdown, 90s–5m extended grace with non-forfeiting "Leave Game" → `abandoned`, 5m+ "Claim Victory" option; late reconnection always permitted before claim).

---

## 8. Unapproved / Superseded Recommendations (Tracked Separately)

- **Edge Functions for Move Validation (`architecture-review.md` §2.2 Approach A):** Originally recommended over DB triggers; **superseded** by atomic PL/pgSQL `SECURITY DEFINER` RPCs with `SELECT ... FOR UPDATE` in `final-architecture-plan.md` §3 and `00004–00007`.
- **AI vs Human Coach (`architecture-review.md` §4):** Proposed as Phase 10+ Future Scope; **not approved** into `final-architecture-plan.md` §16.
- **Daily AI Challenge (`final-architecture-plan.md` §11 Feature D):** Classified strictly as **Optional (Future Scope, Post-Phase 8)**, not a core requirement.
- **Speed Chess Mode (`final-architecture-plan.md` §16):** Listed as High Value (Phase 3) in the master registry, but **deferred/omitted** from the approved `phase3-player-vs-ai-plan.md`.
