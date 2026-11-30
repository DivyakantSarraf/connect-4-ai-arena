-- Phase 5 Milestone 2.3.2A: Authoritative start_game RPC

-- ---------------------------------------------------------------------------
-- 1. Private helper for structured multiplayer_games snapshots
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.build_game_snapshot(p_game_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT pg_catalog.jsonb_build_object(
    'id', g.id,
    'room_id', g.room_id,
    'game_number', g.game_number,
    'board', g.board,
    'starting_player', g.starting_player,
    'current_player', g.current_player,
    'status', g.status,
    'winner', g.winner,
    'winning_cells', g.winning_cells,
    'move_history', g.move_history,
    'move_count', g.move_count,
    'version', g.version,
    'p1_rematch_requested', g.p1_rematch_requested,
    'p2_rematch_requested', g.p2_rematch_requested,
    'created_at', g.created_at,
    'updated_at', g.updated_at
  )
  FROM public.multiplayer_games g
  WHERE g.id = p_game_id;
$$;

ALTER FUNCTION private.build_game_snapshot(uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION private.build_game_snapshot(uuid) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. RPC: public.start_game
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.start_game(p_room_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
  v_now timestamptz;
  v_room public.game_rooms%ROWTYPE;
  v_existing_game public.multiplayer_games%ROWTYPE;
  v_caller_seat smallint;
  v_player_count integer;
  v_seat1_count integer;
  v_seat2_count integer;
  v_starting_player smallint;
  v_game_id uuid;
  v_room_snapshot jsonb;
  v_game_snapshot jsonb;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'UNAUTHENTICATED',
      'message', 'Authentication is required to start a game.',
      'room', NULL,
      'game', NULL,
      'players', '[]'::jsonb
    );
  END IF;

  IF p_room_id IS NULL THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'INVALID_ROOM_ID',
      'message', 'A valid room ID is required.',
      'room', NULL,
      'game', NULL,
      'players', '[]'::jsonb
    );
  END IF;

  -- Lock order: game_rooms -> multiplayer_games -> room_players
  SELECT *
  INTO v_room
  FROM public.game_rooms r
  WHERE r.id = p_room_id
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

  -- Verify caller is a seated member and is the host (seat 1 & host_user_id).
  SELECT rp.seat
  INTO v_caller_seat
  FROM public.room_players rp
  WHERE rp.room_id = v_room.id
    AND rp.user_id = v_user_id;

  IF NOT FOUND OR v_caller_seat <> 1 OR v_room.host_user_id <> v_user_id THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'FORBIDDEN',
      'message', 'Only the room host may start the game.',
      'room', NULL,
      'game', NULL,
      'players', '[]'::jsonb
    );
  END IF;

  v_now := pg_catalog.now();

  -- Enforce lazy expiry before starting. Return without raising so the
  -- expired status update commits cleanly.
  IF v_room.status = 'waiting' AND v_room.expires_at <= v_now THEN
    UPDATE public.game_rooms
    SET status = 'expired',
        expires_at = NULL
    WHERE id = v_room.id;

    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'ROOM_EXPIRED',
      'message', 'This waiting room has expired due to inactivity.',
      'room', NULL,
      'game', NULL,
      'players', '[]'::jsonb
    );
  END IF;

  IF v_room.status = 'expired' THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'ROOM_EXPIRED',
      'message', 'This waiting room has expired due to inactivity.',
      'room', NULL,
      'game', NULL,
      'players', '[]'::jsonb
    );
  END IF;

  -- Idempotent handling when the room is already active.
  IF v_room.status = 'active' THEN
    IF v_room.current_game_id IS NULL THEN
      RETURN pg_catalog.jsonb_build_object(
        'success', false,
        'code', 'INVALID_ROOM_STATE',
        'message', 'Room is active without a valid current game.',
        'room', NULL,
        'game', NULL,
        'players', '[]'::jsonb
      );
    END IF;

    SELECT *
    INTO v_existing_game
    FROM public.multiplayer_games g
    WHERE g.id = v_room.current_game_id
      AND g.room_id = v_room.id
    FOR UPDATE;

    IF NOT FOUND THEN
      RETURN pg_catalog.jsonb_build_object(
        'success', false,
        'code', 'INVALID_ROOM_STATE',
        'message', 'Room current game reference could not be resolved.',
        'room', NULL,
        'game', NULL,
        'players', '[]'::jsonb
      );
    END IF;

    v_room_snapshot := private.build_room_snapshot(v_room.id);
    v_game_snapshot := private.build_game_snapshot(v_existing_game.id);

    RETURN pg_catalog.jsonb_build_object(
      'success', true,
      'code', 'ALREADY_STARTED',
      'message', 'Game has already started.',
      'room', v_room_snapshot -> 'room',
      'game', v_game_snapshot,
      'players', v_room_snapshot -> 'players'
    );
  END IF;

  IF v_room.status IN ('completed', 'closed') THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'ROOM_NOT_JOINABLE',
      'message', 'This room cannot be started in its current state.',
      'room', NULL,
      'game', NULL,
      'players', '[]'::jsonb
    );
  END IF;

  IF v_room.status <> 'waiting' THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'INVALID_ROOM_STATE',
      'message', 'Room is not in a valid waiting state.',
      'room', NULL,
      'game', NULL,
      'players', '[]'::jsonb
    );
  END IF;

  -- Verify exactly two valid players occupy seats 1 and 2.
  SELECT
    pg_catalog.count(*)::integer,
    pg_catalog.count(*) FILTER (WHERE rp.seat = 1)::integer,
    pg_catalog.count(*) FILTER (WHERE rp.seat = 2)::integer
  INTO v_player_count, v_seat1_count, v_seat2_count
  FROM public.room_players rp
  WHERE rp.room_id = v_room.id;

  IF v_player_count <> 2 OR v_seat1_count <> 1 OR v_seat2_count <> 1 THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'ROOM_NOT_READY',
      'message', 'Two seated players are required to start the game.',
      'room', NULL,
      'game', NULL,
      'players', '[]'::jsonb
    );
  END IF;

  v_starting_player := v_room.next_starting_player;

  INSERT INTO public.multiplayer_games (
    room_id,
    game_number,
    board,
    starting_player,
    current_player,
    status,
    winner,
    winning_cells,
    move_history,
    move_count,
    version,
    p1_rematch_requested,
    p2_rematch_requested
  )
  VALUES (
    v_room.id,
    1,
    '[[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0]]'::jsonb,
    v_starting_player,
    v_starting_player,
    'playing',
    NULL,
    NULL,
    '[]'::jsonb,
    0,
    1,
    false,
    false
  )
  RETURNING id INTO v_game_id;

  UPDATE public.game_rooms
  SET status = 'active',
      current_game_id = v_game_id,
      last_activity_at = v_now,
      expires_at = NULL
  WHERE id = v_room.id;

  v_room_snapshot := private.build_room_snapshot(v_room.id);
  v_game_snapshot := private.build_game_snapshot(v_game_id);

  RETURN pg_catalog.jsonb_build_object(
    'success', true,
    'code', 'GAME_STARTED',
    'message', 'Game started.',
    'room', v_room_snapshot -> 'room',
    'game', v_game_snapshot,
    'players', v_room_snapshot -> 'players'
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Ownership and Least-Privilege Execution Grants
-- ---------------------------------------------------------------------------

ALTER FUNCTION public.start_game(uuid) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.start_game(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.start_game(uuid) TO authenticated;
