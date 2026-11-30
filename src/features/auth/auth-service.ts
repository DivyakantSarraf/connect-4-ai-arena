import type { AuthChangeEvent, Session, SupabaseClient } from '@supabase/supabase-js';
import type { UserProfile } from '../../types/auth';
import { validateDisplayName } from './profile-validation';

export interface SessionResult {
  session: Session | null;
  error: string | null;
}

export interface ProfileResult {
  profile: UserProfile | null;
  error: string | null;
}

export interface AuthService {
  isConfigured: () => boolean;
  getConfigError: () => string | null;
  restoreSession: () => Promise<SessionResult>;
  ensureAnonymousSession: () => Promise<SessionResult>;
  signOut: () => Promise<{ error: string | null }>;
  onAuthStateChange: (
    callback: (event: AuthChangeEvent, session: Session | null) => void
  ) => () => void;
  getOwnProfile: (userId: string) => Promise<ProfileResult>;
  updateDisplayName: (userId: string, rawDisplayName: string) => Promise<ProfileResult>;
}

function toSafeAuthError(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = String((err as { message: unknown }).message).trim();
    if (msg.length > 0 && msg.length <= 200) {
      return msg;
    }
  }
  return fallback;
}

/**
 * Creates an authentication & profile service backed by a SupabaseClient.
 * Deduplicates concurrent `ensureAnonymousSession()` calls (e.g. under React StrictMode)
 * and never logs tokens or session payloads.
 */
export function createAuthService(
  client: SupabaseClient | null,
  configError: string | null = null
): AuthService {
  let inFlightEnsure: Promise<SessionResult> | null = null;

  const isConfigured = () => client !== null;
  const getConfigError = () => configError;

  const restoreSession = async (): Promise<SessionResult> => {
    if (!client) {
      return { session: null, error: configError };
    }
    try {
      const { data, error } = await client.auth.getSession();
      if (error) {
        return { session: null, error: toSafeAuthError(error, 'Failed to restore session.') };
      }
      return { session: data.session ?? null, error: null };
    } catch (err) {
      return { session: null, error: toSafeAuthError(err, 'Network error restoring session.') };
    }
  };

  const ensureAnonymousSession = async (): Promise<SessionResult> => {
    if (!client) {
      return {
        session: null,
        error: configError ?? 'Supabase client is not configured.',
      };
    }

    if (inFlightEnsure) {
      return inFlightEnsure;
    }

    inFlightEnsure = (async () => {
      try {
        const existing = await restoreSession();
        if (existing.session) {
          return existing;
        }
        if (existing.error) {
          return existing;
        }

        const { data, error } = await client.auth.signInAnonymously();
        if (error) {
          return {
            session: null,
            error: toSafeAuthError(error, 'Anonymous sign-in failed.'),
          };
        }
        return { session: data.session ?? null, error: null };
      } catch (err) {
        return {
          session: null,
          error: toSafeAuthError(err, 'Network error during anonymous sign-in.'),
        };
      } finally {
        inFlightEnsure = null;
      }
    })();

    return inFlightEnsure;
  };

  const signOut = async (): Promise<{ error: string | null }> => {
    if (!client) {
      return { error: null };
    }
    try {
      const { error } = await client.auth.signOut();
      if (error) {
        return { error: toSafeAuthError(error, 'Failed to sign out.') };
      }
      return { error: null };
    } catch (err) {
      return { error: toSafeAuthError(err, 'Network error during sign-out.') };
    }
  };

  const onAuthStateChange = (
    callback: (event: AuthChangeEvent, session: Session | null) => void
  ): (() => void) => {
    if (!client) {
      return () => {};
    }
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange(callback);
    return () => {
      subscription.unsubscribe();
    };
  };

  const getOwnProfile = async (userId: string): Promise<ProfileResult> => {
    if (!client) {
      return { profile: null, error: configError };
    }
    try {
      const { data, error } = await client
        .from('profiles')
        .select('id, display_name, created_at, updated_at')
        .eq('id', userId)
        .maybeSingle();

      if (error) {
        return { profile: null, error: toSafeAuthError(error, 'Failed to load profile.') };
      }
      return { profile: (data as UserProfile | null) ?? null, error: null };
    } catch (err) {
      return { profile: null, error: toSafeAuthError(err, 'Network error loading profile.') };
    }
  };

  const updateDisplayName = async (
    userId: string,
    rawDisplayName: string
  ): Promise<ProfileResult> => {
    if (!client) {
      return {
        profile: null,
        error: configError ?? 'Supabase client is not configured.',
      };
    }

    const validation = validateDisplayName(rawDisplayName);
    if (!validation.valid) {
      return { profile: null, error: validation.error };
    }

    try {
      const { data, error } = await client
        .from('profiles')
        .update({ display_name: validation.normalized })
        .eq('id', userId)
        .select('id, display_name, created_at, updated_at')
        .single();

      if (error) {
        return {
          profile: null,
          error: toSafeAuthError(error, 'Failed to update display name.'),
        };
      }
      return { profile: data as UserProfile, error: null };
    } catch (err) {
      return {
        profile: null,
        error: toSafeAuthError(err, 'Network error updating display name.'),
      };
    }
  };

  return {
    isConfigured,
    getConfigError,
    restoreSession,
    ensureAnonymousSession,
    signOut,
    onAuthStateChange,
    getOwnProfile,
    updateDisplayName,
  };
}
