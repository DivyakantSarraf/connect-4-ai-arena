import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { StrictMode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { UserProfile } from '../../../types/auth';
import type { AuthService } from '../auth-service';
import { AuthProvider } from '../AuthProvider';
import { useAuth } from '../useAuth';

function makeSession(userId = 'user-1', isAnonymous = true): Session {
  return {
    access_token: 'mock-access',
    refresh_token: 'mock-refresh',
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

function makeProfile(userId = 'user-1', displayName = 'Player 0001'): UserProfile {
  return {
    id: userId,
    display_name: displayName,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  };
}

function TestHarness() {
  const {
    status,
    userId,
    profile,
    error,
    ensureAnonymousSession,
    updateDisplayName,
    signOut,
  } = useAuth();

  return (
    <div>
      <span data-testid="status">{status}</span>
      <span data-testid="user-id">{userId ?? 'none'}</span>
      <span data-testid="display-name">{profile?.display_name ?? 'none'}</span>
      <span data-testid="error">{error ?? 'none'}</span>
      <button onClick={() => void ensureAnonymousSession()}>Join Online</button>
      <button onClick={() => void updateDisplayName('Arena Pro')}>Rename</button>
      <button onClick={() => void signOut()}>Sign Out</button>
    </div>
  );
}

function createStubService(overrides?: Partial<AuthService>): AuthService & {
  emitAuthEvent: (event: AuthChangeEvent, session: Session | null) => void;
} {
  let listener: ((event: AuthChangeEvent, session: Session | null) => void) | null = null;

  return {
    isConfigured: () => true,
    getConfigError: () => null,
    restoreSession: vi.fn().mockResolvedValue({ session: null, error: null }),
    ensureAnonymousSession: vi.fn().mockResolvedValue({ session: makeSession(), error: null }),
    signOut: vi.fn().mockResolvedValue({ error: null }),
    onAuthStateChange: vi.fn((cb) => {
      listener = cb;
      return () => {
        listener = null;
      };
    }),
    getOwnProfile: vi.fn().mockResolvedValue({ profile: makeProfile(), error: null }),
    updateDisplayName: vi
      .fn()
      .mockResolvedValue({ profile: makeProfile('user-1', 'Arena Pro'), error: null }),
    emitAuthEvent(event, session) {
      listener?.(event, session);
    },
    ...overrides,
  };
}

describe('AuthProvider', () => {
  it('handles missing environment configuration without crashing', () => {
    const service = createStubService({
      isConfigured: () => false,
      getConfigError: () => 'Online multiplayer is not configured.',
    });

    render(
      <AuthProvider service={service}>
        <TestHarness />
      </AuthProvider>
    );

    expect(screen.getByTestId('status')).toHaveTextContent('unconfigured');
    expect(screen.getByTestId('error')).toHaveTextContent('Online multiplayer is not configured.');
  });

  it('restores existing session without creating anonymous account on mount', async () => {
    const service = createStubService({
      restoreSession: vi.fn().mockResolvedValue({ session: makeSession('restored-1'), error: null }),
      getOwnProfile: vi
        .fn()
        .mockResolvedValue({ profile: makeProfile('restored-1', 'Restored'), error: null }),
    });

    render(
      <AuthProvider service={service}>
        <TestHarness />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('authenticated');
    });
    expect(screen.getByTestId('user-id')).toHaveTextContent('restored-1');
    expect(screen.getByTestId('display-name')).toHaveTextContent('Restored');
    expect(service.ensureAnonymousSession).not.toHaveBeenCalled();
  });

  it('does not auto-create anonymous account on mount, and handles StrictMode + on-demand sign-in', async () => {
    const service = createStubService();

    render(
      <StrictMode>
        <AuthProvider service={service}>
          <TestHarness />
        </AuthProvider>
      </StrictMode>
    );

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated');
    });
    expect(service.ensureAnonymousSession).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Join Online' }));

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('authenticated');
    });
    expect(screen.getByTestId('display-name')).toHaveTextContent('Player 0001');
  });

  it('handles token refresh, profile update, sign-out, and error recovery', async () => {
    const service = createStubService({
      ensureAnonymousSession: vi
        .fn()
        .mockResolvedValueOnce({ session: null, error: 'Temporary network error' })
        .mockResolvedValueOnce({ session: makeSession('user-1'), error: null }),
    });

    render(
      <AuthProvider service={service}>
        <TestHarness />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated');
    });

    // First attempt fails -> error state
    fireEvent.click(screen.getByRole('button', { name: 'Join Online' }));
    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('error');
    });
    expect(screen.getByTestId('error')).toHaveTextContent('Temporary network error');

    // Retry succeeds -> authenticated
    fireEvent.click(screen.getByRole('button', { name: 'Join Online' }));
    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('authenticated');
    });

    // Token refresh event keeps session authenticated
    act(() => {
      service.emitAuthEvent('TOKEN_REFRESHED', makeSession('user-1'));
    });
    expect(screen.getByTestId('status')).toHaveTextContent('authenticated');

    // Display name update
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
    await waitFor(() => {
      expect(screen.getByTestId('display-name')).toHaveTextContent('Arena Pro');
    });

    // Sign out
    fireEvent.click(screen.getByRole('button', { name: 'Sign Out' }));
    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated');
    });
    expect(screen.getByTestId('user-id')).toHaveTextContent('none');
  });
});
