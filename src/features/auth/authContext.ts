import { createContext } from 'react';
import type { AuthState, UserProfile } from '../../types/auth';

export interface AuthContextValue extends AuthState {
  ensureAnonymousSession: () => Promise<boolean>;
  updateDisplayName: (displayName: string) => Promise<{
    profile: UserProfile | null;
    error: string | null;
  }>;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
