export interface UserProfile {
  id: string;
  display_name: string;
  created_at: string;
  updated_at: string;
}

export type AuthStatus =
  | 'initializing'
  | 'unauthenticated'
  | 'authenticated'
  | 'unconfigured'
  | 'error';

export interface AuthState {
  status: AuthStatus;
  userId: string | null;
  isAnonymous: boolean;
  profile: UserProfile | null;
  error: string | null;
}

export interface ProfileValidationResult {
  valid: boolean;
  normalized: string;
  error: string | null;
}
