-- Phase 5 Milestone 2.2: Row Level Security, private membership helpers, and least-privilege grants

-- ---------------------------------------------------------------------------
-- 1. Private SECURITY DEFINER helpers for non-recursive RLS evaluation
-- ---------------------------------------------------------------------------

-- Returns true only when the current authenticated user has a membership row
-- in public.room_players for p_room_id.
CREATE OR REPLACE FUNCTION private.is_room_member(p_room_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    (SELECT auth.uid()) IS NOT NULL
    AND p_room_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.room_players rp
      WHERE rp.room_id = p_room_id
        AND rp.user_id = (SELECT auth.uid())
    );
$$;

-- Returns true only when the current authenticated user and p_peer_user_id are
-- distinct users who share at least one room in public.room_players.
CREATE OR REPLACE FUNCTION private.is_room_peer(p_peer_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    (SELECT auth.uid()) IS NOT NULL
    AND p_peer_user_id IS NOT NULL
    AND p_peer_user_id <> (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.room_players rp_self
      JOIN public.room_players rp_peer
        ON rp_peer.room_id = rp_self.room_id
      WHERE rp_self.user_id = (SELECT auth.uid())
        AND rp_peer.user_id = p_peer_user_id
    );
$$;

-- Pin SECURITY DEFINER ownership to postgres (which holds BYPASSRLS in Supabase)
-- so helper queries against public.room_players bypass RLS without recursion.
ALTER FUNCTION private.is_room_member(uuid) OWNER TO postgres;
ALTER FUNCTION private.is_room_peer(uuid) OWNER TO postgres;

-- ---------------------------------------------------------------------------
-- 2. Enable Row Level Security on all multiplayer tables
-- ---------------------------------------------------------------------------

ALTER TABLE public.game_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.multiplayer_games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_move_requests ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- 3. RLS Policies (read-only for authenticated room members; no direct writes)
-- ---------------------------------------------------------------------------

-- A. public.game_rooms: Room members may read their room; direct writes denied.
DROP POLICY IF EXISTS "game_rooms_select_member" ON public.game_rooms;
CREATE POLICY "game_rooms_select_member"
ON public.game_rooms
FOR SELECT
TO authenticated
USING ((SELECT private.is_room_member(id)));

-- B. public.room_players: Room members may read seats in their room; direct writes denied.
DROP POLICY IF EXISTS "room_players_select_member" ON public.room_players;
CREATE POLICY "room_players_select_member"
ON public.room_players
FOR SELECT
TO authenticated
USING ((SELECT private.is_room_member(room_id)));

-- C. public.multiplayer_games: Room members may read games in their room; direct writes denied.
DROP POLICY IF EXISTS "multiplayer_games_select_member" ON public.multiplayer_games;
CREATE POLICY "multiplayer_games_select_member"
ON public.multiplayer_games
FOR SELECT
TO authenticated
USING ((SELECT private.is_room_member(room_id)));

-- D. public.game_move_requests: RLS enabled with zero client-facing policies.
--    Only authoritative SECURITY DEFINER RPCs (M2.3) access this table.

-- E. public.profiles: Preserve M1 own-profile policies and add room-peer read access.
DROP POLICY IF EXISTS "profiles_select_room_peer" ON public.profiles;
CREATE POLICY "profiles_select_room_peer"
ON public.profiles
FOR SELECT
TO authenticated
USING ((SELECT private.is_room_peer(id)));

-- ---------------------------------------------------------------------------
-- 4. Explicit Schema, Function, and Table Privileges (Least Privilege)
-- ---------------------------------------------------------------------------

-- Private schema: inaccessible to PUBLIC and anon; USAGE granted to authenticated
-- strictly for evaluating RLS policies that call private.is_room_member / is_room_peer.
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO authenticated;

-- Private RLS helper functions: revoke defaults, grant EXECUTE only to authenticated.
REVOKE ALL ON FUNCTION private.is_room_member(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.is_room_peer(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.is_room_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_room_peer(uuid) TO authenticated;

-- Multiplayer tables: revoke all default/client privileges, then grant SELECT only
-- on game_rooms, room_players, and multiplayer_games to authenticated.
-- game_move_requests remains completely inaccessible to all client roles.
REVOKE ALL ON TABLE
  public.game_rooms,
  public.room_players,
  public.multiplayer_games,
  public.game_move_requests
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE
  public.game_rooms,
  public.room_players,
  public.multiplayer_games
TO authenticated;
