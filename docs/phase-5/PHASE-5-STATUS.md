# Phase 5 – Supabase Integration & Online Multiplayer: Status & Hold Record

**Status:** `ON HOLD`  
**Effective Date:** 2026-11-30  
**Scope Note:** This is a controlled pause to shift active development to **Phase 8 (Educational Mode / Learn AI)**, not a cancellation or removal of Phase 5.

---

## 1. Reason for Hold

PostgreSQL runtime integration, multi-session concurrency, Row Level Security (RLS), and privilege/security verification (`M2.4`) require an isolated PostgreSQL or Supabase CLI/Docker environment, or explicit authorization to test against hosted Supabase:

- Neither local PostgreSQL (`psql`, `postgres`, `initdb`, `pg_ctl`), Docker, nor Supabase CLI is currently installed in the development environment.
- Executing M2.4 test SQL against the hosted Supabase Cloud project has not been authorized.

---

## 2. Milestone Status Summary

| Milestone | Scope | Status | Verification Level |
|---|---|---|---|
| **M1** | Supabase Foundation & Anonymous Authentication (`00001_create_profiles.sql`, client config, `AuthProvider`, `auth-service`, profile validation) | **Completed & Approved** | Unit tests + manual verification against hosted Supabase |
| **M2.1** | Multiplayer Database Schema, Constraints, Indexes & JSON Validators (`00002_create_multiplayer_tables.sql`) | **Implemented & Approved** | Static SQL inspection only *(not runtime-tested in PostgreSQL)* |
| **M2.2** | RLS Policies, `private` Security-Definer Helpers & Least-Privilege Grants (`00003_enable_rls_and_grants.sql`) | **Implemented & Approved** | Static SQL inspection only *(not runtime-tested in PostgreSQL)* |
| **M2.3.1** | `create_room` & `join_room` Authoritative RPCs (`00004_create_room_rpcs.sql`) | **Implemented & Approved** | Static SQL inspection only *(not runtime-tested in PostgreSQL)* |
| **M2.3.2A** | `start_game` Authoritative RPC (`00005_start_game_rpc.sql`) | **Implemented & Approved** | Static SQL inspection only *(not runtime-tested in PostgreSQL)* |
| **M2.3.2B** | `submit_move` Authoritative RPC, Win/Draw Evaluator & Replay Consistency (`00006_submit_move_rpc.sql`) | **Implemented & Approved** | Static SQL inspection only *(not runtime-tested in PostgreSQL)* |
| **M2.3.3** | `close_room`, `request_rematch` & `respond_rematch` RPCs (`00007_close_and_rematch_rpcs.sql`) | **Implemented & Approved** | Static SQL inspection only *(not runtime-tested in PostgreSQL)* |
| **M2.4** | PostgreSQL Integration Testing & Security Audit | **NOT COMPLETED – ON HOLD** | Blocked on PostgreSQL runtime environment |
| **M3+** | Multiplayer Client Services, Realtime Sync & UI | **Not Started – On Hold** | Pending M2.4 completion |

> [!IMPORTANT]
> **Implemented vs. Runtime-Tested:** Migrations `00002` through `00007` have passed static SQL and architectural review, but **have not been executed or runtime-tested against PostgreSQL or hosted Supabase**.

---

## 3. Preserved Migration Inventory (`supabase/migrations/`)

All migration files are preserved untouched in `supabase/migrations/`:

1. `supabase/migrations/00001_create_profiles.sql` *(applied during M1)*
2. `supabase/migrations/00002_create_multiplayer_tables.sql` *(unapplied)*
3. `supabase/migrations/00003_enable_rls_and_grants.sql` *(unapplied)*
4. `supabase/migrations/00004_create_room_rpcs.sql` *(unapplied)*
5. `supabase/migrations/00005_start_game_rpc.sql` *(unapplied)*
6. `supabase/migrations/00006_submit_move_rpc.sql` *(unapplied)*
7. `supabase/migrations/00007_close_and_rematch_rpcs.sql` *(unapplied)*

---

## 4. Outstanding M2.4 Deliverables (Required Before M3)

1. **Migration Validation:** Apply `00001`–`00007` sequentially and verify all tables, constraints, indexes, triggers, functions, and `postgres` ownership.
2. **RPC Integration Tests:** Runtime tests for `create_room`, `join_room`, `start_game`, `submit_move`, `close_room`, `request_rematch`, and `respond_rematch`.
3. **Game Integrity Tests:** Gravity, full-column rejection, 4-direction wins, draw detection, invalid board/history/winner/`winning_cells`/`current_player` replay rejection, version conflicts, and idempotent retries.
4. **Concurrency Tests:** Simultaneous moves, duplicate `request_id` retries, reused key with mismatched payload, concurrent room joins, and simultaneous rematch acceptance creating exactly one new game.
5. **Security & RLS Audit:** `anon` denial, non-member isolation, non-host closure denial, direct DML denial, shared-room-only profile visibility, `private.*` execution denial, and Supabase Advisor checks.
6. **Expiry Tests:** 30-minute waiting-room lazy expiry commit, active-game non-expiry, and expired-room rejection.

---

## 5. Conditions Required to Resume Phase 5

To resume Phase 5 at **M2.4**, one of the following must be provided:
1. Install local PostgreSQL / Docker Desktop / Supabase CLI for isolated local migration and integration testing; **or**
2. Explicitly authorize executing `00002`–`00007` and the M2.4 verification suite against a dedicated hosted Supabase staging/test branch or project.

---

## 6. Hosted Database Confirmation

No SQL was executed against the hosted Supabase project, and no hosted database schemas, tables, policies, or functions were created or altered during this pause. `.env.local` remains untouched and excluded from Git via `.gitignore` (`*.local`, `.env.*`).
