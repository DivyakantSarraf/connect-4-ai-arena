-- Phase 5 Milestone 2.3.2B: Authoritative submit_move RPC and board evaluation helper

-- ---------------------------------------------------------------------------
-- 1. Private helper: Connect Four win/draw evaluator
--    Mirrors src/engine/rules.ts (6x7 board, 4-in-a-row across 4 directions).
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.evaluate_board_state(
  p_board jsonb,
  p_move_count smallint
)
RETURNS jsonb
LANGUAGE plpgsql
IMMUTABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_dirs CONSTANT integer[][] := ARRAY[
    ARRAY[0, 1],   -- horizontal
    ARRAY[1, 0],   -- vertical
    ARRAY[1, 1],   -- diagonal falling (\)
    ARRAY[-1, 1]   -- diagonal rising (/)
  ];
  v_row integer;
  v_col integer;
  v_cell integer;
  v_dir_idx integer;
  v_d_row integer;
  v_d_col integer;
  v_end_row integer;
  v_end_col integer;
  v_step integer;
  v_r integer;
  v_c integer;
  v_matched boolean;
  v_cells jsonb;
BEGIN
  FOR v_row IN 0..5 LOOP
    FOR v_col IN 0..6 LOOP
      v_cell := ((p_board -> v_row -> v_col) #>> '{}')::integer;
      CONTINUE WHEN v_cell = 0;

      FOR v_dir_idx IN 1..4 LOOP
        v_d_row := v_dirs[v_dir_idx][1];
        v_d_col := v_dirs[v_dir_idx][2];
        v_end_row := v_row + (v_d_row * 3);
        v_end_col := v_col + (v_d_col * 3);

        IF v_end_row < 0 OR v_end_row > 5 OR v_end_col < 0 OR v_end_col > 6 THEN
          CONTINUE;
        END IF;

        v_matched := true;
        v_cells := pg_catalog.jsonb_build_array(
          pg_catalog.jsonb_build_object('row', v_row, 'col', v_col)
        );

        FOR v_step IN 1..3 LOOP
          v_r := v_row + (v_d_row * v_step);
          v_c := v_col + (v_d_col * v_step);
          IF ((p_board -> v_r -> v_c) #>> '{}')::integer <> v_cell THEN
            v_matched := false;
            EXIT;
          END IF;
          v_cells := v_cells || pg_catalog.jsonb_build_array(
            pg_catalog.jsonb_build_object('row', v_r, 'col', v_c)
          );
        END LOOP;

        IF v_matched THEN
          RETURN pg_catalog.jsonb_build_object(
            'status', 'won',
            'winner', v_cell,
            'winning_cells', v_cells
          );
        END IF;
      END LOOP;
    END LOOP;
  END LOOP;

  IF p_move_count >= 42 THEN
    RETURN pg_catalog.jsonb_build_object(
      'status', 'draw',
      'winner', NULL,
      'winning_cells', NULL
    );
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'status', 'playing',
    'winner', NULL,
    'winning_cells', NULL
  );
END;
$$;

ALTER FUNCTION private.evaluate_board_state(jsonb, smallint) OWNER TO postgres;
REVOKE ALL ON FUNCTION private.evaluate_board_state(jsonb, smallint) FROM PUBLIC, anon, authenticated;

-- Replays move_history from an empty 6x7 board starting with starting_player
-- and verifies that board, move_count, status, current_player, winner, and
-- winning_cells match the replay-derived state.
CREATE OR REPLACE FUNCTION private.verify_game_replay_consistency(
  p_board jsonb,
  p_move_history jsonb,
  p_move_count smallint,
  p_starting_player smallint,
  p_current_player smallint,
  p_status text,
  p_winner smallint,
  p_winning_cells jsonb
)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_len integer;
  v_idx integer;
  v_col integer;
  v_row_idx integer;
  v_landing_row integer;
  v_replay_board jsonb := '[[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0]]'::jsonb;
  v_replay_player smallint;
  v_replay_status text := 'playing';
  v_eval jsonb;
  v_expected_winner smallint;
  v_expected_cells jsonb;
BEGIN
  IF p_starting_player NOT IN (1, 2) OR p_current_player NOT IN (1, 2) THEN
    RETURN false;
  END IF;

  IF NOT private.is_valid_board(p_board)
     OR NOT private.is_valid_move_history(p_move_history) THEN
    RETURN false;
  END IF;

  v_len := pg_catalog.jsonb_array_length(p_move_history);
  IF v_len <> p_move_count OR private.count_board_pieces(p_board) <> p_move_count THEN
    RETURN false;
  END IF;

  v_replay_player := p_starting_player;
  v_eval := private.evaluate_board_state(v_replay_board, 0::smallint);

  FOR v_idx IN 0..(v_len - 1) LOOP
    -- Reject any historical move occurring after the game has already ended.
    IF v_replay_status <> 'playing' THEN
      RETURN false;
    END IF;

    v_col := ((p_move_history -> v_idx) #>> '{}')::integer;
    IF v_col < 0 OR v_col > 6 THEN
      RETURN false;
    END IF;

    v_landing_row := NULL;
    FOR v_row_idx IN REVERSE 5..0 LOOP
      IF ((v_replay_board -> v_row_idx -> v_col) #>> '{}')::integer = 0 THEN
        v_landing_row := v_row_idx;
        EXIT;
      END IF;
    END LOOP;

    -- Reject historical moves into a full column.
    IF v_landing_row IS NULL THEN
      RETURN false;
    END IF;

    v_replay_board := pg_catalog.jsonb_set(
      v_replay_board,
      ARRAY[v_landing_row::text, v_col::text],
      pg_catalog.to_jsonb(v_replay_player::integer),
      false
    );

    v_eval := private.evaluate_board_state(v_replay_board, (v_idx + 1)::smallint);
    v_replay_status := v_eval ->> 'status';

    IF v_replay_status = 'playing' THEN
      v_replay_player := 3 - v_replay_player;
    END IF;
  END LOOP;

  IF v_replay_board <> p_board THEN
    RETURN false;
  END IF;

  IF v_replay_status <> p_status THEN
    RETURN false;
  END IF;

  IF v_replay_player <> p_current_player THEN
    RETURN false;
  END IF;

  IF p_status = 'playing' THEN
    IF p_winner IS NOT NULL OR p_winning_cells IS NOT NULL THEN
      RETURN false;
    END IF;
  ELSIF p_status = 'won' THEN
    v_expected_winner := (v_eval ->> 'winner')::smallint;
    v_expected_cells := v_eval -> 'winning_cells';

    IF p_winner IS DISTINCT FROM v_expected_winner THEN
      RETURN false;
    END IF;

    IF p_winning_cells IS NULL
       OR NOT private.is_valid_winning_cells(p_winning_cells)
       OR p_winning_cells IS DISTINCT FROM v_expected_cells THEN
      RETURN false;
    END IF;
  ELSIF p_status = 'draw' THEN
    IF p_winner IS NOT NULL
       OR p_winning_cells IS NOT NULL
       OR p_move_count <> 42 THEN
      RETURN false;
    END IF;
  ELSE
    RETURN false;
  END IF;

  RETURN true;
END;
$$;

ALTER FUNCTION private.verify_game_replay_consistency(jsonb, jsonb, smallint, smallint, smallint, text, smallint, jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION private.verify_game_replay_consistency(jsonb, jsonb, smallint, smallint, smallint, text, smallint, jsonb) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. RPC: public.submit_move
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.submit_move(
  p_game_id uuid,
  p_column integer,
  p_expected_version integer,
  p_request_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
  v_now timestamptz;
  v_room_id uuid;
  v_room public.game_rooms%ROWTYPE;
  v_game public.multiplayer_games%ROWTYPE;
  v_caller_seat smallint;
  v_existing_req public.game_move_requests%ROWTYPE;
  v_room_snapshot jsonb;
  v_game_snapshot jsonb;
  v_row_idx integer;
  v_cell integer;
  v_landing_row integer;
  v_next_board jsonb;
  v_next_history jsonb;
  v_next_move_count smallint;
  v_next_version integer;
  v_eval jsonb;
  v_next_status text;
  v_next_winner smallint;
  v_next_winning_cells jsonb;
  v_next_player smallint;
  v_response jsonb;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'UNAUTHENTICATED',
      'message', 'Authentication is required to submit a move.',
      'room', NULL,
      'game', NULL,
      'players', '[]'::jsonb
    );
  END IF;

  IF p_game_id IS NULL
     OR p_column IS NULL
     OR p_column < 0
     OR p_column > 6
     OR p_expected_version IS NULL
     OR p_expected_version < 1
     OR p_request_id IS NULL THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'INVALID_ARGUMENT',
      'message', 'Valid game ID, column (0-6), expected version (>= 1), and request ID are required.',
      'room', NULL,
      'game', NULL,
      'players', '[]'::jsonb
    );
  END IF;

  -- Resolve room_id first so locks are acquired in strict order:
  -- game_rooms -> multiplayer_games -> room_players
  SELECT g.room_id
  INTO v_room_id
  FROM public.multiplayer_games g
  WHERE g.id = p_game_id;

  IF NOT FOUND THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'GAME_NOT_FOUND',
      'message', 'Game not found.',
      'room', NULL,
      'game', NULL,
      'players', '[]'::jsonb
    );
  END IF;

  SELECT *
  INTO v_room
  FROM public.game_rooms r
  WHERE r.id = v_room_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'ROOM_NOT_FOUND',
      'message', 'Room not found.',
      'room', NULL,
      'game', NULL,
      'players', '[]'::jsonb
    );
  END IF;

  SELECT *
  INTO v_game
  FROM public.multiplayer_games g
  WHERE g.id = p_game_id
    AND g.room_id = v_room.id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'GAME_NOT_FOUND',
      'message', 'Game not found.',
      'room', NULL,
      'game', NULL,
      'players', '[]'::jsonb
    );
  END IF;

  -- Verify caller membership before checking or returning any idempotency record.
  SELECT rp.seat
  INTO v_caller_seat
  FROM public.room_players rp
  WHERE rp.room_id = v_room.id
    AND rp.user_id = v_user_id;

  IF NOT FOUND OR v_caller_seat NOT IN (1, 2) THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'FORBIDDEN',
      'message', 'You are not a player in this room.',
      'room', NULL,
      'game', NULL,
      'players', '[]'::jsonb
    );
  END IF;

  -- Idempotency lookup serialized under game_rooms + multiplayer_games FOR UPDATE.
  SELECT *
  INTO v_existing_req
  FROM public.game_move_requests gmr
  WHERE gmr.game_id = p_game_id
    AND gmr.user_id = v_user_id
    AND gmr.request_id = p_request_id;

  IF FOUND THEN
    v_room_snapshot := private.build_room_snapshot(v_room.id);
    v_game_snapshot := private.build_game_snapshot(v_game.id);

    IF v_existing_req.column_index <> p_column
       OR v_existing_req.expected_version <> p_expected_version THEN
      RETURN pg_catalog.jsonb_build_object(
        'success', false,
        'code', 'IDEMPOTENCY_KEY_REUSED',
        'message', 'Idempotency request ID was already used with a different move payload.',
        'room', v_room_snapshot -> 'room',
        'game', v_game_snapshot,
        'players', v_room_snapshot -> 'players'
      );
    END IF;

    RETURN v_existing_req.response_snapshot || pg_catalog.jsonb_build_object(
      'replayed', true,
      'latest_game', v_game_snapshot
    );
  END IF;

  v_room_snapshot := private.build_room_snapshot(v_room.id);
  v_game_snapshot := private.build_game_snapshot(v_game.id);

  IF v_room.status <> 'active' THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'ROOM_NOT_ACTIVE',
      'message', 'This room is not currently active.',
      'room', v_room_snapshot -> 'room',
      'game', v_game_snapshot,
      'players', v_room_snapshot -> 'players'
    );
  END IF;

  IF v_room.current_game_id IS DISTINCT FROM v_game.id THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'GAME_NOT_CURRENT',
      'message', 'This game is no longer the active game for the room.',
      'room', v_room_snapshot -> 'room',
      'game', v_game_snapshot,
      'players', v_room_snapshot -> 'players'
    );
  END IF;

  IF v_game.status <> 'playing' THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'GAME_NOT_PLAYING',
      'message', 'This game has already finished.',
      'room', v_room_snapshot -> 'room',
      'game', v_game_snapshot,
      'players', v_room_snapshot -> 'players'
    );
  END IF;

  -- Verify existing board, move_history, move_count, status, and current_player
  -- consistency by replaying move_history from an empty 6x7 board.
  IF NOT private.verify_game_replay_consistency(
    v_game.board,
    v_game.move_history,
    v_game.move_count,
    v_game.starting_player,
    v_game.current_player,
    v_game.status,
    v_game.winner,
    v_game.winning_cells
  ) THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'INVALID_GAME_STATE',
      'message', 'Stored game state failed replay integrity validation.',
      'room', v_room_snapshot -> 'room',
      'game', v_game_snapshot,
      'players', v_room_snapshot -> 'players'
    );
  END IF;

  IF v_game.version <> p_expected_version THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'VERSION_CONFLICT',
      'message', 'Game state has advanced. Please sync with the latest version.',
      'expected_version', p_expected_version,
      'current_version', v_game.version,
      'room', v_room_snapshot -> 'room',
      'game', v_game_snapshot,
      'players', v_room_snapshot -> 'players'
    );
  END IF;

  IF v_game.current_player <> v_caller_seat THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'NOT_YOUR_TURN',
      'message', 'It is not your turn.',
      'room', v_room_snapshot -> 'room',
      'game', v_game_snapshot,
      'players', v_room_snapshot -> 'players'
    );
  END IF;

  -- Apply Connect Four gravity: scan from bottom row (5) upward to top row (0).
  v_landing_row := NULL;
  FOR v_row_idx IN REVERSE 5..0 LOOP
    v_cell := ((v_game.board -> v_row_idx -> p_column) #>> '{}')::integer;
    IF v_cell = 0 THEN
      v_landing_row := v_row_idx;
      EXIT;
    END IF;
  END LOOP;

  IF v_landing_row IS NULL THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'COLUMN_FULL',
      'message', 'The selected column is full.',
      'room', v_room_snapshot -> 'room',
      'game', v_game_snapshot,
      'players', v_room_snapshot -> 'players'
    );
  END IF;

  v_next_board := pg_catalog.jsonb_set(
    v_game.board,
    ARRAY[v_landing_row::text, p_column::text],
    pg_catalog.to_jsonb(v_caller_seat::integer),
    false
  );
  v_next_history := v_game.move_history || pg_catalog.jsonb_build_array(p_column);
  v_next_move_count := v_game.move_count + 1;
  v_next_version := v_game.version + 1;

  v_eval := private.evaluate_board_state(v_next_board, v_next_move_count);
  v_next_status := v_eval ->> 'status';

  IF v_next_status = 'won' THEN
    v_next_winner := (v_eval ->> 'winner')::smallint;
    v_next_winning_cells := v_eval -> 'winning_cells';
    v_next_player := v_game.current_player;
  ELSIF v_next_status = 'draw' THEN
    v_next_winner := NULL;
    v_next_winning_cells := NULL;
    v_next_player := v_game.current_player;
  ELSE
    v_next_winner := NULL;
    v_next_winning_cells := NULL;
    v_next_player := 3 - v_caller_seat;
  END IF;

  v_now := pg_catalog.now();

  UPDATE public.multiplayer_games
  SET board = v_next_board,
      current_player = v_next_player,
      status = v_next_status,
      winner = v_next_winner,
      winning_cells = v_next_winning_cells,
      move_history = v_next_history,
      move_count = v_next_move_count,
      version = v_next_version
  WHERE id = v_game.id;

  IF v_next_status IN ('won', 'draw') THEN
    UPDATE public.game_rooms
    SET status = 'completed',
        last_activity_at = v_now,
        expires_at = NULL
    WHERE id = v_room.id;
  ELSE
    UPDATE public.game_rooms
    SET last_activity_at = v_now
    WHERE id = v_room.id;
  END IF;

  v_room_snapshot := private.build_room_snapshot(v_room.id);
  v_game_snapshot := private.build_game_snapshot(v_game.id);

  v_response := pg_catalog.jsonb_build_object(
    'success', true,
    'code', 'MOVE_ACCEPTED',
    'message', 'Move accepted.',
    'replayed', false,
    'move', pg_catalog.jsonb_build_object(
      'row', v_landing_row,
      'column', p_column,
      'player', v_caller_seat
    ),
    'room', v_room_snapshot -> 'room',
    'game', v_game_snapshot,
    'players', v_room_snapshot -> 'players'
  );

  INSERT INTO public.game_move_requests (
    game_id,
    user_id,
    request_id,
    column_index,
    expected_version,
    resulting_version,
    response_snapshot
  )
  VALUES (
    v_game.id,
    v_user_id,
    p_request_id,
    p_column::smallint,
    p_expected_version,
    v_next_version,
    v_response
  );

  RETURN v_response;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Ownership and Least-Privilege Execution Grants
-- ---------------------------------------------------------------------------

ALTER FUNCTION public.submit_move(uuid, integer, integer, uuid) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.submit_move(uuid, integer, integer, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_move(uuid, integer, integer, uuid) TO authenticated;
