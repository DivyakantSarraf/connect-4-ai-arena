import type { ProfileValidationResult } from '../../types/auth';

export const DISPLAY_NAME_MIN_LENGTH = 2;
export const DISPLAY_NAME_MAX_LENGTH = 24;

// Letters, numbers, spaces, underscores, hyphens, and periods only.
const SAFE_DISPLAY_NAME_PATTERN = /^[\p{L}\p{N} _.-]+$/u;

function hasControlCharacter(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

/** Trims outer whitespace and collapses consecutive spaces into a single space. */
export function normalizeDisplayName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

/** Validates a player display name for length and safe characters. */
export function validateDisplayName(raw: string): ProfileValidationResult {
  const trimmed = raw.trim();
  const normalized = normalizeDisplayName(raw);

  if (hasControlCharacter(trimmed)) {
    return {
      valid: false,
      normalized,
      error: 'Display name contains invalid control characters.',
    };
  }

  if (normalized.length < DISPLAY_NAME_MIN_LENGTH) {
    return {
      valid: false,
      normalized,
      error: `Display name must be at least ${DISPLAY_NAME_MIN_LENGTH} characters.`,
    };
  }

  if (normalized.length > DISPLAY_NAME_MAX_LENGTH) {
    return {
      valid: false,
      normalized,
      error: `Display name must be at most ${DISPLAY_NAME_MAX_LENGTH} characters.`,
    };
  }

  if (!SAFE_DISPLAY_NAME_PATTERN.test(normalized)) {
    return {
      valid: false,
      normalized,
      error:
        'Display name may only contain letters, numbers, spaces, underscores, hyphens, and periods.',
    };
  }

  return {
    valid: true,
    normalized,
    error: null,
  };
}
