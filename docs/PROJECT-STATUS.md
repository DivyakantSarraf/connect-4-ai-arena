# Connect Four – The AI Arena: Project Status

**Last Updated:** 2026-11-30  
**Active Focus Transition:** Phase 5 paused at M2.4; preparing to begin Phase 8 (Educational Mode).

---

## Phase Implementation Status

| Phase | Title | Status | Verification Summary |
|---|---|---|---|
| **Phase 1** | Core Game & Local PvP | **Complete** | Unit & component tests passing (`board`, `rules`, `game`, `LocalGamePage`) |
| **Phase 2** | AI Engine | **Complete** | Correctness, evaluation, move-ordering, minimax, iterative-deepening & TT benchmark tests passing |
| **Phase 3** | Player vs AI | **Complete** | `SinglePlayerPage` & difficulty calibration tests passing |
| **Phase 4** | AI Battle & AI Laboratory | **Complete** | `AIBattlePage`, `LaboratoryPage`, `useAILaboratory`, `AIConfigForm` & `export-report` tests passing |
| **Phase 5** | Supabase Integration & Online Multiplayer | **Partially Implemented — ON HOLD at M2.4** | M1 verified; M2.1–M2.3.3 (`00002`–`00007`) statically reviewed only; **no PostgreSQL runtime testing completed** |
| **Phase 6** | AI Tournament | **Planned — Not Started** | Original scope preserved in `docs/PROJECT-ROADMAP.md` |
| **Phase 7** | Match History & Replay | **Planned — Not Started** | Original scope preserved in `docs/PROJECT-ROADMAP.md` |
| **Phase 8** | Educational Mode ("Learn AI") | **Planned — Ready to Start** | Original scope recovered; 100% client-side; zero dependency on Phase 5 |
| **Phase 9** | Polish & Deployment | **Planned — Not Started** | Original scope preserved in `docs/PROJECT-ROADMAP.md` |

---

## Important Clarifications

1. **Online Multiplayer Is Not Production-Ready:** Phase 5 migrations `00002`–`00007` have passed static SQL review, but PostgreSQL runtime integration, concurrency, RLS, and security testing (`M2.4`) have **not** been executed. See [PHASE-5-STATUS.md](phase-5/PHASE-5-STATUS.md).
2. **Client-Side Quality Baseline:** Phases 1–4 and Phase 5 M1 client code pass `tsc -b`, `oxlint`, `vitest run` (25 test files, 210 tests), and `vite build`.
