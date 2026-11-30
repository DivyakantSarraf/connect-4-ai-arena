-- Phase 5 Milestone 2.3.3: Authoritative close_room, request_rematch, and respond_rematch RPCs

-- ---------------------------------------------------------------------------
-- 1. Private helper: shared atomic rematch decision handler
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.apply_rematch_decision(
  p_game_id uuid,
  p_accept boolean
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
  v_player_count integer;
  v_seat1_count integer;
  v_seat2_count integer;
  v_next_starter smallint;
  v_new_game_id uuid;
  v_room_snapshot jsonb;
  v_game_snapshot jsonb;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'UNAUTHENTICATED',
      'message', 'Authentication is required for rematch actions.',
      'rematch_started', false,
      'room', NULL,
      'game', NULL,
      'players', '[]'::jsonb
    );
  END IF;

  IF p_game_id IS NULL OR p_accept IS NULL THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'INVALID_ARGUMENT',
      'message', 'Valid game ID and rematch decision are required.',
      'rematch_started', false,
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
      'rematch_started', false,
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
      'rematch_started', false,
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
      'rematch_started', false,
      'room', NULL,
      'game', NULL,
      'players', '[]'::jsonb
    );
  END IF;

  -- Verify caller is a seated player in this room before disclosing any state.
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
      'rematch_started', false,
      'room', NULL,
      'game', NULL,
      'players', '[]'::jsonb
    );
  END IF;

  v_room_snapshot := private.build_room_snapshot(v_room.id);
  v_game_snapshot := CASE
    WHEN v_room.current_game_id IS NOT NULL THEN private.build_game_snapshot(v_room.current_game_id)
    ELSE private.build_game_snapshot(v_game.id)
  END;

  IF v_room.status = 'closed' THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'ROOM_CLOSED',
      'message', 'This room has been closed.',
      'rematch_started', false,
      'room', v_room_snapshot -> 'room',
      'game', v_game_snapshot,
      'players', v_room_snapshot -> 'players'
    );
  END IF;

  IF v_room.status = 'expired' THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'ROOM_EXPIRED',
      'message', 'This room has expired.',
      'rematch_started', false,
      'room', v_room_snapshot -> 'room',
      'game', v_game_snapshot,
      'players', v_room_snapshot -> 'players'
    );
  END IF;

  IF v_room.current_game_id IS DISTINCT FROM v_game.id THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'STALE_GAME',
      'message', 'Only the current completed game can be rematched.',
      'rematch_started', false,
      'room', v_room_snapshot -> 'room',
      'game', v_game_snapshot,
      'players', v_room_snapshot -> 'players'
    );
  END IF;

  IF v_room.status <> 'completed' OR v_game.status NOT IN ('won', 'draw') THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'GAME_NOT_FINISHED',
      'message', 'Rematch is only available after the current game finishes.',
      'rematch_started', false,
      'room', v_room_snapshot -> 'room',
      'game', v_game_snapshot,
      'players', v_room_snapshot -> 'players'
    );
  END IF;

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
      'message', 'Two seated players are required for a rematch.',
      'rematch_started', false,
      'room', v_room_snapshot -> 'room',
      'game', v_game_snapshot,
      'players', v_room_snapshot -> 'players'
    );
  END IF;

  v_now := pg_catalog.now();

  IF NOT p_accept THEN
    UPDATE public.multiplayer_games
    SET p1_rematch_requested = false,
        p2_rematch_requested = false
    WHERE id = v_game.id;

    UPDATE public.game_rooms
    SET last_activity_at = v_now
    WHERE id = v_room.id;

    v_room_snapshot := private.build_room_snapshot(v_room.id);
    v_game_snapshot := private.build_game_snapshot(v_game.id);

    RETURN pg_catalog.jsonb_build_object(
      'success', true,
      'code', 'REMATCH_DECLINED',
      'message', 'Rematch declined.',
      'rematch_started', false,
      'room', v_room_snapshot -> 'room',
      'game', v_game_snapshot,
      'players', v_room_snapshot -> 'players'
    );
  END IF;

  -- Record caller agreement atomically under the held game_rooms + multiplayer_games locks.
  UPDATE public.multiplayer_games
  SET p1_rematch_requested = CASE WHEN v_caller_seat = 1 THEN true ELSE p1_rematch_requested END,
      p2_rematch_requested = CASE WHEN v_caller_seat = 2 THEN true ELSE p2_rematch_requested END
  WHERE id = v_game.id
  RETURNING * INTO v_game;

  IF v_game.p1_rematch_requested AND v_game.p2_rematch_requested THEN
    -- Alternate starting player: initial=1 -> rematch1=2 -> rematch2=1 -> ...
    v_next_starter := 3 - v_game.starting_player;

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
      v_game.game_number + 1,
      '[[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0]]'::jsonb,
      v_next_starter,
      v_next_starter,
      'playing',
      NULL,
      NULL,
      '[]'::jsonb,
      0,
      1,
      false,
      false
    )
    RETURNING id INTO v_new_game_id;

    UPDATE public.game_rooms
    SET status = 'active',
        current_game_id = v_new_game_id,
        next_starting_player = 3 - v_next_starter,
        last_activity_at = v_now,
        expires_at = NULL
    WHERE id = v_room.id;

    v_room_snapshot := private.build_room_snapshot(v_room.id);
    v_game_snapshot := private.build_game_snapshot(v_new_game_id);

    RETURN pg_catalog.jsonb_build_object(
      'success', true,
      'code', 'REMATCH_STARTED',
      'message', 'Rematch started.',
      'rematch_started', true,
      'room', v_room_snapshot -> 'room',
      'game', v_game_snapshot,
      'players', v_room_snapshot -> 'players'
    );
  END IF;

  UPDATE public.game_rooms
  SET last_activity_at = v_now
  WHERE id = v_room.id;

  v_room_snapshot := private.build_room_snapshot(v_room.id);
  v_game_snapshot := private.build_game_snapshot(v_game.id);

  RETURN pg_catalog.jsonb_build_object(
    'success', true,
    'code', 'REMATCH_REQUESTED',
    'message', 'Rematch requested. Waiting for opponent.',
    'rematch_started', false,
    'room', v_room_snapshot -> 'room',
    'game', v_game_snapshot,
    'players', v_room_snapshot -> 'players'
  );
END;
$$;

ALTER FUNCTION private.apply_rematch_decision(uuid, boolean) OWNER TO postgres;
REVOKE ALL ON FUNCTION private.apply_rematch_decision(uuid, boolean) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. RPC: public.close_room
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.close_room(p_room_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
  v_now timestamptz;
  v_room public.game_rooms%ROWTYPE;
  v_game public.multiplayer_games%ROWTYPE;
  v_caller_seat smallint;
  v_room_snapshot jsonb;
  v_game_snapshot jsonb;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'UNAUTHENTICATED',
      'message', 'Authentication is required to close a room.',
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

  IF v_room.current_game_id IS NOT NULL THEN
    SELECT *
    INTO v_game
    FROM public.multiplayer_games g
    WHERE g.id = v_room.current_game_id
      AND g.room_id = v_room.id
    FOR UPDATE;
  END IF;

  SELECT rp.seat
  INTO v_caller_seat
  FROM public.room_players rp
  WHERE rp.room_id = v_room.id
    AND rp.user_id = v_user_id;

  IF NOT FOUND OR v_caller_seat <> 1 OR v_room.host_user_id <> v_user_id THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'FORBIDDEN',
      'message', 'Only the room host may close the room.',
      'room', NULL,
      'game', NULL,
      'players', '[]'::jsonb
    );
  END IF;

  v_now := pg_catalog.now();

  IF v_room.status = 'waiting' AND v_room.expires_at <= v_now THEN
    UPDATE public.game_rooms
    SET status = 'expired',
        expires_at = NULL
    WHERE id = v_room.id;

    v_room_snapshot := private.build_room_snapshot(v_room.id);

    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'ROOM_EXPIRED',
      'message', 'This waiting room has already expired.',
      'room', v_room_snapshot -> 'room',
      'game', NULL,
      'players', v_room_snapshot -> 'players'
    );
  END IF;

  IF v_room.status = 'expired' THEN
    v_room_snapshot := private.build_room_snapshot(v_room.id);
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'ROOM_EXPIRED',
      'message', 'This waiting room has already expired.',
      'room', v_room_snapshot -> 'room',
      'game', NULL,
      'players', v_room_snapshot -> 'players'
    );
  END IF;

  IF v_room.status = 'closed' THEN
    v_room_snapshot := private.build_room_snapshot(v_room.id);
    v_game_snapshot := CASE
      WHEN v_room.current_game_id IS NOT NULL THEN private.build_game_snapshot(v_room.current_game_id)
      ELSE NULL
    END;

    RETURN pg_catalog.jsonb_build_object(
      'success', true,
      'code', 'ROOM_ALREADY_CLOSED',
      'message', 'Room is already closed.',
      'room', v_room_snapshot -> 'room',
      'game', v_game_snapshot,
      'players', v_room_snapshot -> 'players'
    );
  END IF;

  -- Host closure is allowed from waiting, active, or completed.
  -- Preserves multiplayer_games history and never awards a winner on active close.
  UPDATE public.game_rooms
  SET status = 'closed',
      last_activity_at = v_now,
      expires_at = NULL
  WHERE id = v_room.id;

  v_room_snapshot := private.build_room_snapshot(v_room.id);
  v_game_snapshot := CASE
    WHEN v_room.current_game_id IS NOT NULL THEN private.build_game_snapshot(v_room.current_game_id)
    ELSE NULL
  END;

  RETURN pg_catalog.jsonb_build_object(
    'success', true,
    'code', 'ROOM_CLOSED',
    'message', 'Room closed.',
    'room', v_room_snapshot -> 'room',
    'game', v_game_snapshot,
    'players', v_room_snapshot -> 'players'
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. RPCs: public.request_rematch and public.respond_rematch
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.request_rematch(p_game_id uuid)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT private.apply_rematch_decision(p_game_id, true);
$$;

CREATE OR REPLACE FUNCTION public.respond_rematch(
  p_game_id uuid,
  p_accept boolean
)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT private.apply_rematch_decision(p_game_id, p_accept);
$$;

-- ---------------------------------------------------------------------------
-- 4. Ownership and Least-Privilege Execution Grants
-- ---------------------------------------------------------------------------

ALTER FUNCTION public.close_room(uuid) OWNER TO postgres;
ALTER FUNCTION public.request_rematch(uuid) OWNER TO postgres;
ALTER FUNCTION public.respond_rematch(uuid, boolean) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.close_room(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.request_rematch(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.respond_rematch(uuid, boolean) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.close_room(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_rematch(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.respond_rematch(uuid, boolean) TO authenticated;
