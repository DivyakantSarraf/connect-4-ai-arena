import type { AuthChangeEvent, Session, SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import type { UserProfile } from '../../../types/auth';
import { createAuthService } from '../auth-service';

function makeSession(userId = 'user-123', isAnonymous = true): Session {
  return {
    access_token: 'mock-access-token',
    refresh_token: 'mock-refresh-token',
    expires_in: 3600,
    token_type: 'bearer',
    user: {
      id: userId,
      is_anonymous: isAnonymous,
      app_metadata: {},
      user_metadata: {},
      aud: 'authenticated',
      created_at: '2026-01-01T00:00:00Z',
    },
  };
}

function makeProfile(userId = 'user-123', displayName = 'Player 1234'): UserProfile {
  return {
    id: userId,
    display_name: displayName,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  };
}

function createMockSupabaseClient(overrides?: {
  getSession?: ReturnType<typeof vi.fn>;
  signInAnonymously?: ReturnType<typeof vi.fn>;
  signOut?: ReturnType<typeof vi.fn>;
  onAuthStateChange?: ReturnType<typeof vi.fn>;
  maybeSingle?: ReturnType<typeof vi.fn>;
  single?: ReturnType<typeof vi.fn>;
}) {
  const maybeSingle = overrides?.maybeSingle ?? vi.fn().mockResolvedValue({ data: makeProfile(), error: null });
  const single = overrides?.single ?? vi.fn().mockResolvedValue({ data: makeProfile('user-123', 'Updated Name'), error: null });

  const eqSelect = vi.fn().mockReturnValue({ maybeSingle });
  const selectAfterFrom = vi.fn().mockReturnValue({ eq: eqSelect });

  const selectAfterUpdate = vi.fn().mockReturnValue({ single });
  const eqUpdate = vi.fn().mockReturnValue({ select: selectAfterUpdate });
  const update = vi.fn().mockReturnValue({ eq: eqUpdate });

  const from = vi.fn().mockReturnValue({
    select: selectAfterFrom,
    update,
  });

  const auth = {
    getSession: overrides?.getSession ?? vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
    signInAnonymously:
      overrides?.signInAnonymously ??
      vi.fn().mockResolvedValue({ data: { session: makeSession() }, error: null }),
    signOut: overrides?.signOut ?? vi.fn().mockResolvedValue({ error: null }),
    onAuthStateChange:
      overrides?.onAuthStateChange ??
      vi.fn().mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } }),
  };

  return {
    client: { auth, from } as unknown as SupabaseClient,
    spies: {
      ...auth,
      from,
      update,
      maybeSingle,
      single,
    },
  };
}

describe('auth-service', () => {
  it('handles missing configuration safely without throwing', async () => {
    const service = createAuthService(null, 'Missing config');
    expect(service.isConfigured()).toBe(false);
    expect(service.getConfigError()).toBe('Missing config');

    expect(await service.restoreSession()).toEqual({
      session: null,
      error: 'Missing config',
    });
    expect(await service.ensureAnonymousSession()).toEqual({
      session: null,
      error: 'Missing config',
    });
    expect(await service.updateDisplayName('user-1', 'Valid')).toEqual({
      profile: null,
      error: 'Missing config',
    });
  });

  it('restores an existing session without calling signInAnonymously', async () => {
    const existing = makeSession('user-existing');
    const { client, spies } = createMockSupabaseClient({
      getSession: vi.fn().mockResolvedValue({ data: { session: existing }, error: null }),
    });

    const service = createAuthService(client);
    const result = await service.ensureAnonymousSession();

    expect(result.session?.user.id).toBe('user-existing');
    expect(result.error).toBeNull();
    expect(spies.signInAnonymously).not.toHaveBeenCalled();
  });

  it('signs in anonymously when no session exists and deduplicates concurrent calls', async () => {
    let resolveSignIn!: (value: { data: { session: Session }; error: null }) => void;
    const signInPromise = new Promise<{ data: { session: Session }; error: null }>((resolve) => {
      resolveSignIn = resolve;
    });

    const signInAnonymously = vi.fn().mockReturnValue(signInPromise);
    const { client } = createMockSupabaseClient({ signInAnonymously });
    const service = createAuthService(client);

    const p1 = service.ensureAnonymousSession();
    const p2 = service.ensureAnonymousSession();

    // Yield microtasks so getSession() resolves and signInAnonymously() is invoked once
    await Promise.resolve();
    await Promise.resolve();

    resolveSignIn({ data: { session: makeSession('anon-1') }, error: null });

    const [r1, r2] = await Promise.all([p1, p2]);
    expect(signInAnonymously).toHaveBeenCalledTimes(1);
    expect(r1.session?.user.id).toBe('anon-1');
    expect(r2.session?.user.id).toBe('anon-1');
  });

  it('retrieves own profile and updates valid display names', async () => {
    const { client, spies } = createMockSupabaseClient();
    const service = createAuthService(client);

    const fetched = await service.getOwnProfile('user-123');
    expect(fetched.error).toBeNull();
    expect(fetched.profile?.display_name).toBe('Player 1234');

    const updated = await service.updateDisplayName('user-123', '  Updated Name  ');
    expect(updated.error).toBeNull();
    expect(updated.profile?.display_name).toBe('Updated Name');
    expect(spies.update).toHaveBeenCalledWith({ display_name: 'Updated Name' });
  });

  it('rejects invalid display names before calling Supabase', async () => {
    const { client, spies } = createMockSupabaseClient();
    const service = createAuthService(client);

    const result = await service.updateDisplayName('user-123', '!');
    expect(result.profile).toBeNull();
    expect(result.error).toBeTruthy();
    expect(spies.from).not.toHaveBeenCalled();
  });

  it('subscribes and unsubscribes to auth state changes', () => {
    const unsubscribe = vi.fn();
    const holder: {
      cb: ((event: AuthChangeEvent, session: Session | null) => void) | null;
    } = { cb: null };
    const onAuthStateChange = vi.fn((cb: (event: AuthChangeEvent, session: Session | null) => void) => {
      holder.cb = cb;
      return { data: { subscription: { unsubscribe } } };
    });

    const { client } = createMockSupabaseClient({ onAuthStateChange });
    const service = createAuthService(client);
    const listener = vi.fn();

    const cleanup = service.onAuthStateChange(listener);
    expect(onAuthStateChange).toHaveBeenCalledTimes(1);

    const session = makeSession();
    holder.cb?.('TOKEN_REFRESHED', session);
    expect(listener).toHaveBeenCalledWith('TOKEN_REFRESHED', session);

    cleanup();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});
