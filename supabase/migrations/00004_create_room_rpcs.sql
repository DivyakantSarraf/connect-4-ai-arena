-- Phase 5 Milestone 2.3.1: Authoritative create_room and join_room RPCs

-- ---------------------------------------------------------------------------
-- 1. Private helper functions for party-code generation and room snapshots
-- ---------------------------------------------------------------------------

-- Generates a cryptographically random 6-character party code using the
-- unambiguous alphabet ABCDEFGHJKMNPQRSTUVWXYZ23456789 (31 characters).
-- Uses rejection sampling (byte < 248, where 248 = 8 * 31) to avoid modulo bias.
CREATE OR REPLACE FUNCTION private.generate_party_code()
RETURNS text
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_alphabet CONSTANT text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_code text := '';
  v_bytes bytea;
  v_i integer;
  v_byte integer;
  v_idx integer;
BEGIN
  WHILE pg_catalog.char_length(v_code) < 6 LOOP
    v_bytes := extensions.gen_random_bytes(16);
    FOR v_i IN 0..15 LOOP
      v_byte := pg_catalog.get_byte(v_bytes, v_i);
      IF v_byte < 248 THEN
        v_idx := (v_byte % 31) + 1;
        v_code := v_code || pg_catalog.substr(v_alphabet, v_idx, 1);
        EXIT WHEN pg_catalog.char_length(v_code) = 6;
      END IF;
    END LOOP;
  END LOOP;

  RETURN v_code;
END;
$$;

-- Builds a structured room + seated players snapshot (including display names)
-- for authorized room RPC responses.
CREATE OR REPLACE FUNCTION private.build_room_snapshot(p_room_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT pg_catalog.jsonb_build_object(
    'room',
    (
      SELECT pg_catalog.jsonb_build_object(
        'id', r.id,
        'party_code', r.party_code,
        'host_user_id', r.host_user_id,
        'status', r.status,
        'hints_enabled', r.hints_enabled,
        'next_starting_player', r.next_starting_player,
        'current_game_id', r.current_game_id,
        'last_activity_at', r.last_activity_at,
        'expires_at', r.expires_at,
        'created_at', r.created_at,
        'updated_at', r.updated_at
      )
      FROM public.game_rooms r
      WHERE r.id = p_room_id
    ),
    'players',
    COALESCE(
      (
        SELECT pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'user_id', rp.user_id,
            'seat', rp.seat,
            'display_name', COALESCE(pr.display_name, 'Player'),
            'joined_at', rp.joined_at
          )
          ORDER BY rp.seat ASC
        )
        FROM public.room_players rp
        LEFT JOIN public.profiles pr
          ON pr.id = rp.user_id
        WHERE rp.room_id = p_room_id
      ),
      '[]'::jsonb
    )
  );
$$;

ALTER FUNCTION private.generate_party_code() OWNER TO postgres;
ALTER FUNCTION private.build_room_snapshot(uuid) OWNER TO postgres;

REVOKE ALL ON FUNCTION private.generate_party_code() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.build_room_snapshot(uuid) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. RPC 1: public.create_room
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.create_room(p_hints_enabled boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
  v_now timestamptz;
  v_hints boolean;
  v_party_code text;
  v_room_id uuid;
  v_attempt integer;
  v_constraint text;
  v_snapshot jsonb;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'UNAUTHENTICATED',
      'message', 'Authentication is required to create a room.',
      'room', NULL,
      'players', '[]'::jsonb
    );
  END IF;

  v_now := pg_catalog.now();
  v_hints := COALESCE(p_hints_enabled, false);

  FOR v_attempt IN 1..10 LOOP
    v_party_code := private.generate_party_code();
    BEGIN
      INSERT INTO public.game_rooms (
        party_code,
        host_user_id,
        status,
        hints_enabled,
        next_starting_player,
        last_activity_at,
        expires_at
      )
      VALUES (
        v_party_code,
        v_user_id,
        'waiting',
        v_hints,
        1,
        v_now,
        v_now + interval '30 minutes'
      )
      RETURNING id INTO v_room_id;

      EXIT;
    EXCEPTION
      WHEN unique_violation THEN
        GET STACKED DIAGNOSTICS v_constraint = CONSTRAINT_NAME;
        IF v_constraint <> 'game_rooms_party_code_key' THEN
          RAISE;
        END IF;
        IF v_attempt = 10 THEN
          RETURN pg_catalog.jsonb_build_object(
            'success', false,
            'code', 'PARTY_CODE_EXHAUSTED',
            'message', 'Unable to allocate a unique party code. Please try again.',
            'room', NULL,
            'players', '[]'::jsonb
          );
        END IF;
    END;
  END LOOP;

  -- Register the host in seat 1 within the same atomic transaction.
  -- Any failure here rolls back the game_rooms insert as well.
  INSERT INTO public.room_players (room_id, user_id, seat)
  VALUES (v_room_id, v_user_id, 1);

  v_snapshot := private.build_room_snapshot(v_room_id);

  RETURN pg_catalog.jsonb_build_object(
    'success', true,
    'code', 'ROOM_CREATED',
    'message', 'Room created.',
    'seat', 1,
    'room', v_snapshot -> 'room',
    'players', v_snapshot -> 'players'
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. RPC 2: public.join_room
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.join_room(p_party_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
  v_code text;
  v_now timestamptz;
  v_room public.game_rooms%ROWTYPE;
  v_existing_seat smallint;
  v_player_count integer;
  v_snapshot jsonb;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'UNAUTHENTICATED',
      'message', 'Authentication is required to join a room.',
      'room', NULL,
      'players', '[]'::jsonb
    );
  END IF;

  v_code := pg_catalog.upper(pg_catalog.btrim(COALESCE(p_party_code, '')));
  IF v_code !~ '^[A-HJKMNP-Z2-9]{6}$' THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'INVALID_PARTY_CODE',
      'message', 'Party code must be 6 valid characters.',
      'room', NULL,
      'players', '[]'::jsonb
    );
  END IF;

  -- Lock the target room row before checking expiry, membership, or capacity.
  SELECT *
  INTO v_room
  FROM public.game_rooms r
  WHERE r.party_code = v_code
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'ROOM_NOT_FOUND',
      'message', 'No room matches that party code.',
      'room', NULL,
      'players', '[]'::jsonb
    );
  END IF;

  v_now := pg_catalog.now();

  -- Enforce lazy expiry before any existing-member shortcut so expired rooms
  -- cannot be revived. Return without raising so the status update commits.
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
      'players', '[]'::jsonb
    );
  END IF;

  IF v_room.status = 'expired' THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'ROOM_EXPIRED',
      'message', 'This waiting room has expired due to inactivity.',
      'room', NULL,
      'players', '[]'::jsonb
    );
  END IF;

  IF v_room.status <> 'waiting' THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'ROOM_NOT_JOINABLE',
      'message', 'This room is no longer accepting players.',
      'room', NULL,
      'players', '[]'::jsonb
    );
  END IF;

  -- Existing-member retry: return current membership without creating a second seat.
  SELECT rp.seat
  INTO v_existing_seat
  FROM public.room_players rp
  WHERE rp.room_id = v_room.id
    AND rp.user_id = v_user_id;

  IF FOUND THEN
    UPDATE public.game_rooms
    SET last_activity_at = v_now,
        expires_at = v_now + interval '30 minutes'
    WHERE id = v_room.id;

    v_snapshot := private.build_room_snapshot(v_room.id);

    RETURN pg_catalog.jsonb_build_object(
      'success', true,
      'code', 'ALREADY_MEMBER',
      'message', 'Already seated in this room.',
      'seat', v_existing_seat,
      'room', v_snapshot -> 'room',
      'players', v_snapshot -> 'players'
    );
  END IF;

  SELECT pg_catalog.count(*)::integer
  INTO v_player_count
  FROM public.room_players rp
  WHERE rp.room_id = v_room.id;

  IF v_player_count >= 2 THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', false,
      'code', 'ROOM_FULL',
      'message', 'This room already has two players.',
      'room', NULL,
      'players', '[]'::jsonb
    );
  END IF;

  -- Assign joining player to seat 2; unique constraints enforce no duplicate seats/users.
  INSERT INTO public.room_players (room_id, user_id, seat)
  VALUES (v_room.id, v_user_id, 2);

  UPDATE public.game_rooms
  SET last_activity_at = v_now,
      expires_at = v_now + interval '30 minutes'
  WHERE id = v_room.id;

  v_snapshot := private.build_room_snapshot(v_room.id);

  RETURN pg_catalog.jsonb_build_object(
    'success', true,
    'code', 'ROOM_JOINED',
    'message', 'Joined room.',
    'seat', 2,
    'room', v_snapshot -> 'room',
    'players', v_snapshot -> 'players'
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Ownership and Least-Privilege Execution Grants
-- ---------------------------------------------------------------------------

ALTER FUNCTION public.create_room(boolean) OWNER TO postgres;
ALTER FUNCTION public.join_room(text) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.create_room(boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.join_room(text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.create_room(boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_room(text) TO authenticated;
