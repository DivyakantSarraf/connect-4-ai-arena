import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { getSupabaseClient, getSupabaseConfigError } from '../../lib/supabase';
import type { AuthState, UserProfile } from '../../types/auth';
import { createAuthService, type AuthService } from './auth-service';
import { AuthContext } from './authContext';

interface AuthProviderProps {
  children: ReactNode;
  service?: AuthService;
}

function createInitialState(service: AuthService): AuthState {
  if (!service.isConfigured()) {
    return {
      status: 'unconfigured',
      userId: null,
      isAnonymous: false,
      profile: null,
      error: service.getConfigError(),
    };
  }

  return {
    status: 'initializing',
    userId: null,
    isAnonymous: false,
    profile: null,
    error: null,
  };
}

/**
 * Provides Supabase session and profile state across the application.
 * Restores any persisted session on mount without creating anonymous accounts
 * until `ensureAnonymousSession()` is explicitly requested by an online flow.
 */
export function AuthProvider({ children, service: injectedService }: AuthProviderProps) {
  const service = useMemo(
    () =>
      injectedService ??
      createAuthService(getSupabaseClient(), getSupabaseConfigError()),
    [injectedService]
  );

  const [state, setState] = useState<AuthState>(() => createInitialState(service));
  const mountedRef = useRef(true);

  const loadProfileForSession = useCallback(
    async (session: Session) => {
      const userId = session.user.id;
      const isAnonymous = Boolean(session.user.is_anonymous);

      setState((prev) => ({
        ...prev,
        status: 'authenticated',
        userId,
        isAnonymous,
        error: null,
      }));

      const { profile, error } = await service.getOwnProfile(userId);
      if (!mountedRef.current) return;

      setState((prev) => {
        if (prev.userId !== userId) return prev;
        return {
          ...prev,
          profile: profile ?? prev.profile,
          error: error ?? null,
        };
      });
    },
    [service]
  );

  useEffect(() => {
    mountedRef.current = true;

    if (!service.isConfigured()) {
      return () => {
        mountedRef.current = false;
      };
    }

    const unsubscribe = service.onAuthStateChange((event, session) => {
      if (!mountedRef.current) return;

      if (event === 'SIGNED_OUT' || !session) {
        setState({
          status: 'unauthenticated',
          userId: null,
          isAnonymous: false,
          profile: null,
          error: null,
        });
        return;
      }

      if (
        event === 'INITIAL_SESSION' ||
        event === 'SIGNED_IN' ||
        event === 'TOKEN_REFRESHED' ||
        event === 'USER_UPDATED'
      ) {
        void loadProfileForSession(session);
      }
    });

    void (async () => {
      const { session, error } = await service.restoreSession();
      if (!mountedRef.current) return;

      if (error) {
        setState({
          status: 'error',
          userId: null,
          isAnonymous: false,
          profile: null,
          error,
        });
        return;
      }

      if (session) {
        await loadProfileForSession(session);
      } else {
        setState({
          status: 'unauthenticated',
          userId: null,
          isAnonymous: false,
          profile: null,
          error: null,
        });
      }
    })();

    return () => {
      mountedRef.current = false;
      unsubscribe();
    };
  }, [loadProfileForSession, service]);

  const ensureAnonymousSession = useCallback(async (): Promise<boolean> => {
    if (!service.isConfigured()) {
      setState(createInitialState(service));
      return false;
    }

    const { session, error } = await service.ensureAnonymousSession();
    if (!mountedRef.current) return Boolean(session);

    if (error || !session) {
      setState((prev) => ({
        ...prev,
        status: 'error',
        error: error ?? 'Failed to establish anonymous session.',
      }));
      return false;
    }

    await loadProfileForSession(session);
    return true;
  }, [loadProfileForSession, service]);

  const refreshProfile = useCallback(async (): Promise<void> => {
    if (!state.userId) return;
    const { profile, error } = await service.getOwnProfile(state.userId);
    if (!mountedRef.current) return;
    setState((prev) => ({
      ...prev,
      profile: profile ?? prev.profile,
      error,
    }));
  }, [service, state.userId]);

  const updateDisplayName = useCallback(
    async (
      displayName: string
    ): Promise<{ profile: UserProfile | null; error: string | null }> => {
      if (!state.userId) {
        return { profile: null, error: 'You must be signed in to update your profile.' };
      }

      const result = await service.updateDisplayName(state.userId, displayName);
      if (!mountedRef.current) return result;

      if (result.profile) {
        setState((prev) => ({
          ...prev,
          profile: result.profile,
          error: null,
        }));
      }
      return result;
    },
    [service, state.userId]
  );

  const signOut = useCallback(async (): Promise<void> => {
    const { error } = await service.signOut();
    if (!mountedRef.current) return;
    if (error) {
      setState((prev) => ({ ...prev, error }));
      return;
    }
    setState({
      status: 'unauthenticated',
      userId: null,
      isAnonymous: false,
      profile: null,
      error: null,
    });
  }, [service]);

  return (
    <AuthContext.Provider
      value={{
        ...state,
        ensureAnonymousSession,
        updateDisplayName,
        refreshProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
