-- Phase 5 Milestone 2.1: Multiplayer database schema, constraints, indexes, and validation helpers

-- ---------------------------------------------------------------------------
-- 1. Private schema for internal validation helpers (unexposed to Data API)
-- ---------------------------------------------------------------------------

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Private pure validation and trigger helper functions
-- ---------------------------------------------------------------------------

-- Validates that a JSONB value is an exact 6x7 Connect Four board containing only 0, 1, or 2.
-- Rejects strings, booleans, nulls, and fractional numbers before any integer comparison.
CREATE OR REPLACE FUNCTION private.is_valid_board(p_board jsonb)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_row_idx integer;
  v_col_idx integer;
  v_row jsonb;
  v_cell jsonb;
  v_num numeric;
BEGIN
  IF p_board IS NULL
     OR pg_catalog.jsonb_typeof(p_board) <> 'array'
     OR pg_catalog.jsonb_array_length(p_board) <> 6 THEN
    RETURN false;
  END IF;

  FOR v_row_idx IN 0..5 LOOP
    v_row := p_board -> v_row_idx;
    IF v_row IS NULL
       OR pg_catalog.jsonb_typeof(v_row) <> 'array'
       OR pg_catalog.jsonb_array_length(v_row) <> 7 THEN
      RETURN false;
    END IF;

    FOR v_col_idx IN 0..6 LOOP
      v_cell := v_row -> v_col_idx;
      IF v_cell IS NULL OR pg_catalog.jsonb_typeof(v_cell) <> 'number' THEN
        RETURN false;
      END IF;

      v_num := (v_cell #>> '{}')::numeric;
      IF v_num <> pg_catalog.trunc(v_num) OR v_num NOT IN (0, 1, 2) THEN
        RETURN false;
      END IF;
    END LOOP;
  END LOOP;

  RETURN true;
END;
$$;

-- Validates that move_history is a JSONB array of integer column indices in 0..6.
CREATE OR REPLACE FUNCTION private.is_valid_move_history(p_move_history jsonb)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_len integer;
  v_idx integer;
  v_elem jsonb;
  v_num numeric;
BEGIN
  IF p_move_history IS NULL OR pg_catalog.jsonb_typeof(p_move_history) <> 'array' THEN
    RETURN false;
  END IF;

  v_len := pg_catalog.jsonb_array_length(p_move_history);
  IF v_len > 42 THEN
    RETURN false;
  END IF;

  FOR v_idx IN 0..(v_len - 1) LOOP
    v_elem := p_move_history -> v_idx;
    IF v_elem IS NULL OR pg_catalog.jsonb_typeof(v_elem) <> 'number' THEN
      RETURN false;
    END IF;

    v_num := (v_elem #>> '{}')::numeric;
    IF v_num <> pg_catalog.trunc(v_num) OR v_num < 0 OR v_num > 6 THEN
      RETURN false;
    END IF;
  END LOOP;

  RETURN true;
END;
$$;

-- Counts occupied cells (1 or 2) on a validated 6x7 board. Returns -1 if malformed.
CREATE OR REPLACE FUNCTION private.count_board_pieces(p_board jsonb)
RETURNS integer
LANGUAGE plpgsql
IMMUTABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_row_idx integer;
  v_col_idx integer;
  v_num numeric;
  v_count integer := 0;
BEGIN
  IF NOT private.is_valid_board(p_board) THEN
    RETURN -1;
  END IF;

  FOR v_row_idx IN 0..5 LOOP
    FOR v_col_idx IN 0..6 LOOP
      v_num := ((p_board -> v_row_idx -> v_col_idx) #>> '{}')::numeric;
      IF v_num IN (1, 2) THEN
        v_count := v_count + 1;
      END IF;
    END LOOP;
  END LOOP;

  RETURN v_count;
END;
$$;

-- Validates that winning_cells is a JSONB array of >= 4 unique {row, col} coordinate objects
-- with integer rows in 0..5 and integer columns in 0..6.
CREATE OR REPLACE FUNCTION private.is_valid_winning_cells(p_winning_cells jsonb)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_len integer;
  v_idx integer;
  v_item jsonb;
  v_key_count integer;
  v_row_val jsonb;
  v_col_val jsonb;
  v_row_num numeric;
  v_col_num numeric;
  v_cell_idx integer;
  v_seen integer[] := ARRAY[]::integer[];
BEGIN
  IF p_winning_cells IS NULL OR pg_catalog.jsonb_typeof(p_winning_cells) <> 'array' THEN
    RETURN false;
  END IF;

  v_len := pg_catalog.jsonb_array_length(p_winning_cells);
  IF v_len < 4 OR v_len > 42 THEN
    RETURN false;
  END IF;

  FOR v_idx IN 0..(v_len - 1) LOOP
    v_item := p_winning_cells -> v_idx;
    IF v_item IS NULL OR pg_catalog.jsonb_typeof(v_item) <> 'object' THEN
      RETURN false;
    END IF;

    SELECT pg_catalog.count(*)::integer
    INTO v_key_count
    FROM pg_catalog.jsonb_object_keys(v_item);

    IF v_key_count <> 2 OR NOT (v_item ? 'row') OR NOT (v_item ? 'col') THEN
      RETURN false;
    END IF;

    v_row_val := v_item -> 'row';
    v_col_val := v_item -> 'col';

    IF pg_catalog.jsonb_typeof(v_row_val) <> 'number'
       OR pg_catalog.jsonb_typeof(v_col_val) <> 'number' THEN
      RETURN false;
    END IF;

    v_row_num := (v_row_val #>> '{}')::numeric;
    v_col_num := (v_col_val #>> '{}')::numeric;

    IF v_row_num <> pg_catalog.trunc(v_row_num) OR v_row_num < 0 OR v_row_num > 5 THEN
      RETURN false;
    END IF;

    IF v_col_num <> pg_catalog.trunc(v_col_num) OR v_col_num < 0 OR v_col_num > 6 THEN
      RETURN false;
    END IF;

    v_cell_idx := (v_row_num::integer * 7) + v_col_num::integer;
    IF v_cell_idx = ANY(v_seen) THEN
      RETURN false;
    END IF;
    v_seen := pg_catalog.array_append(v_seen, v_cell_idx);
  END LOOP;

  RETURN true;
END;
$$;

-- Keeps updated_at current on row updates for multiplayer tables.
CREATE OR REPLACE FUNCTION private.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;

-- Lock down private helper function execution privileges
REVOKE ALL ON FUNCTION private.is_valid_board(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.is_valid_move_history(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.count_board_pieces(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.is_valid_winning_cells(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.set_updated_at() FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Tables & Constraints
-- ---------------------------------------------------------------------------

-- A. game_rooms: Room creation, party code, host, settings, and lifecycle
CREATE TABLE IF NOT EXISTS public.game_rooms (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  party_code text NOT NULL
    CONSTRAINT game_rooms_party_code_key UNIQUE
    CONSTRAINT game_rooms_party_code_format CHECK (party_code ~ '^[A-HJKMNP-Z2-9]{6}$'),
  host_user_id uuid NOT NULL
    CONSTRAINT game_rooms_host_user_id_fkey REFERENCES auth.users(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'waiting'
    CONSTRAINT game_rooms_status_check CHECK (status IN ('waiting', 'active', 'completed', 'closed', 'expired')),
  hints_enabled boolean NOT NULL DEFAULT false,
  next_starting_player smallint NOT NULL DEFAULT 1
    CONSTRAINT game_rooms_next_starting_player_check CHECK (next_starting_player IN (1, 2)),
  current_game_id uuid NULL,
  last_activity_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  expires_at timestamptz NULL DEFAULT (pg_catalog.now() + interval '30 minutes'),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT game_rooms_expiry_lifecycle_check CHECK (
    (status = 'waiting' AND expires_at IS NOT NULL)
    OR
    (status IN ('active', 'completed', 'closed', 'expired') AND expires_at IS NULL)
  )
);

-- B. room_players: Room membership and fixed seat assignment (max 2 players)
CREATE TABLE IF NOT EXISTS public.room_players (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  room_id uuid NOT NULL
    CONSTRAINT room_players_room_id_fkey REFERENCES public.game_rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL
    CONSTRAINT room_players_user_id_fkey REFERENCES auth.users(id) ON DELETE CASCADE,
  seat smallint NOT NULL
    CONSTRAINT room_players_seat_check CHECK (seat IN (1, 2)),
  joined_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT room_players_room_id_user_id_key UNIQUE (room_id, user_id),
  CONSTRAINT room_players_room_id_seat_key UNIQUE (room_id, seat)
);

-- C. multiplayer_games: Authoritative Connect Four match state
CREATE TABLE IF NOT EXISTS public.multiplayer_games (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  room_id uuid NOT NULL
    CONSTRAINT multiplayer_games_room_id_fkey REFERENCES public.game_rooms(id) ON DELETE CASCADE,
  game_number integer NOT NULL DEFAULT 1
    CONSTRAINT multiplayer_games_game_number_check CHECK (game_number >= 1),
  board jsonb NOT NULL DEFAULT '[[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0]]'::jsonb
    CONSTRAINT multiplayer_games_board_valid CHECK (private.is_valid_board(board)),
  starting_player smallint NOT NULL
    CONSTRAINT multiplayer_games_starting_player_check CHECK (starting_player IN (1, 2)),
  current_player smallint NOT NULL
    CONSTRAINT multiplayer_games_current_player_check CHECK (current_player IN (1, 2)),
  status text NOT NULL DEFAULT 'playing'
    CONSTRAINT multiplayer_games_status_check CHECK (status IN ('playing', 'won', 'draw')),
  winner smallint NULL
    CONSTRAINT multiplayer_games_winner_check CHECK (winner IS NULL OR winner IN (1, 2)),
  winning_cells jsonb NULL
    CONSTRAINT multiplayer_games_winning_cells_valid CHECK (
      winning_cells IS NULL OR private.is_valid_winning_cells(winning_cells)
    ),
  move_history jsonb NOT NULL DEFAULT '[]'::jsonb
    CONSTRAINT multiplayer_games_move_history_valid CHECK (private.is_valid_move_history(move_history)),
  move_count smallint NOT NULL DEFAULT 0
    CONSTRAINT multiplayer_games_move_count_check CHECK (move_count BETWEEN 0 AND 42),
  version integer NOT NULL DEFAULT 1
    CONSTRAINT multiplayer_games_version_check CHECK (version >= 1),
  p1_rematch_requested boolean NOT NULL DEFAULT false,
  p2_rematch_requested boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT multiplayer_games_id_room_id_key UNIQUE (id, room_id),
  CONSTRAINT multiplayer_games_room_id_game_number_key UNIQUE (room_id, game_number),
  CONSTRAINT multiplayer_games_history_count_check CHECK (pg_catalog.jsonb_array_length(move_history) = move_count),
  CONSTRAINT multiplayer_games_board_count_check CHECK (private.count_board_pieces(board) = move_count),
  CONSTRAINT multiplayer_games_status_outcome_check CHECK (
    (status = 'playing' AND winner IS NULL AND winning_cells IS NULL)
    OR
    (status = 'won' AND winner IN (1, 2) AND winning_cells IS NOT NULL)
    OR
    (status = 'draw' AND winner IS NULL AND winning_cells IS NULL AND move_count = 42)
  )
);

-- D. Composite FK ensuring game_rooms.current_game_id always belongs to the same room
ALTER TABLE public.game_rooms
  ADD CONSTRAINT game_rooms_current_game_fkey
  FOREIGN KEY (current_game_id, id)
  REFERENCES public.multiplayer_games (id, room_id)
  ON DELETE SET NULL (current_game_id);

-- E. game_move_requests: Scoped idempotency ledger for submit_move
CREATE TABLE IF NOT EXISTS public.game_move_requests (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  game_id uuid NOT NULL
    CONSTRAINT game_move_requests_game_id_fkey REFERENCES public.multiplayer_games(id) ON DELETE CASCADE,
  user_id uuid NOT NULL
    CONSTRAINT game_move_requests_user_id_fkey REFERENCES auth.users(id) ON DELETE CASCADE,
  request_id uuid NOT NULL,
  column_index smallint NOT NULL
    CONSTRAINT game_move_requests_column_index_check CHECK (column_index BETWEEN 0 AND 6),
  expected_version integer NOT NULL
    CONSTRAINT game_move_requests_expected_version_check CHECK (expected_version >= 1),
  resulting_version integer NOT NULL
    CONSTRAINT game_move_requests_resulting_version_check CHECK (resulting_version >= 1),
  response_snapshot jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT game_move_requests_game_user_request_key UNIQUE (game_id, user_id, request_id)
);

-- ---------------------------------------------------------------------------
-- 4. Triggers
-- ---------------------------------------------------------------------------

DROP TRIGGER IF EXISTS game_rooms_set_updated_at ON public.game_rooms;
CREATE TRIGGER game_rooms_set_updated_at
BEFORE UPDATE ON public.game_rooms
FOR EACH ROW
EXECUTE FUNCTION private.set_updated_at();

DROP TRIGGER IF EXISTS multiplayer_games_set_updated_at ON public.multiplayer_games;
CREATE TRIGGER multiplayer_games_set_updated_at
BEFORE UPDATE ON public.multiplayer_games
FOR EACH ROW
EXECUTE FUNCTION private.set_updated_at();

-- ---------------------------------------------------------------------------
-- 5. Indexes
-- ---------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS game_rooms_host_user_id_idx
  ON public.game_rooms (host_user_id);

CREATE INDEX IF NOT EXISTS game_rooms_current_game_idx
  ON public.game_rooms (current_game_id);

CREATE INDEX IF NOT EXISTS game_rooms_waiting_expires_idx
  ON public.game_rooms (expires_at)
  WHERE status = 'waiting';

CREATE INDEX IF NOT EXISTS room_players_user_id_idx
  ON public.room_players (user_id);

CREATE INDEX IF NOT EXISTS multiplayer_games_room_id_idx
  ON public.multiplayer_games (room_id);

CREATE INDEX IF NOT EXISTS game_move_requests_user_id_idx
  ON public.game_move_requests (user_id);

-- ---------------------------------------------------------------------------
-- 6. Baseline Table Privilege Lockdown (RLS & SELECT grants added in M2.2)
-- ---------------------------------------------------------------------------

REVOKE ALL ON TABLE
  public.game_rooms,
  public.room_players,
  public.multiplayer_games,
  public.game_move_requests
FROM PUBLIC, anon, authenticated;
