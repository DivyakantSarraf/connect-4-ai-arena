import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseEnvConfig {
  url: string;
  publishableKey: string;
}

export interface SupabaseConfigResult {
  config: SupabaseEnvConfig | null;
  error: string | null;
}

/** Validates required Vite Supabase environment variables without throwing. */
export function validateSupabaseEnv(
  env: Record<string, string | undefined> = import.meta.env
): SupabaseConfigResult {
  const url = env.VITE_SUPABASE_URL?.trim();
  const publishableKey = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!url || !publishableKey) {
    return {
      config: null,
      error:
        'Online multiplayer is not configured. Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY.',
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    return {
      config: null,
      error: 'Invalid VITE_SUPABASE_URL format.',
    };
  }

  if (parsedUrl.protocol !== 'https:') {
    return {
      config: null,
      error: 'VITE_SUPABASE_URL must use HTTPS.',
    };
  }

  if (!publishableKey.startsWith('sb_publishable_')) {
    return {
      config: null,
      error: 'VITE_SUPABASE_PUBLISHABLE_KEY must be a valid publishable key.',
    };
  }

  return {
    config: { url, publishableKey },
    error: null,
  };
}

let cachedClient: SupabaseClient | null = null;
let cachedConfigError: string | null = null;
let initialized = false;

/**
 * Returns the singleton Supabase browser client, or `null` if environment
 * configuration is missing or invalid (so local game modes remain unaffected).
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (!initialized) {
    const { config, error } = validateSupabaseEnv();
    cachedConfigError = error;
    if (config) {
      cachedClient = createClient(config.url, config.publishableKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false,
        },
      });
    }
    initialized = true;
  }
  return cachedClient;
}

/** Returns any configuration validation error detected during client setup. */
export function getSupabaseConfigError(): string | null {
  if (!initialized) {
    getSupabaseClient();
  }
  return cachedConfigError;
}
