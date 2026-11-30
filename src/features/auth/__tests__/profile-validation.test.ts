import { describe, expect, it } from 'vitest';
import {
  DISPLAY_NAME_MAX_LENGTH,
  DISPLAY_NAME_MIN_LENGTH,
  normalizeDisplayName,
  validateDisplayName,
} from '../profile-validation';

describe('profile-validation', () => {
  it('normalizes leading/trailing and repeated internal whitespace', () => {
    expect(normalizeDisplayName('   Player   One  ')).toBe('Player One');
  });

  it('accepts valid display names within 2-24 chars', () => {
    expect(validateDisplayName('  Alex_99  ')).toEqual({
      valid: true,
      normalized: 'Alex_99',
      error: null,
    });
    expect(validateDisplayName('A.B-1').valid).toBe(true);
    expect(validateDisplayName('AB').valid).toBe(true);
    expect(validateDisplayName('X'.repeat(DISPLAY_NAME_MAX_LENGTH)).valid).toBe(true);
  });

  it('rejects empty or too-short display names', () => {
    const empty = validateDisplayName('   ');
    expect(empty.valid).toBe(false);
    expect(empty.error).toContain(String(DISPLAY_NAME_MIN_LENGTH));

    const oneChar = validateDisplayName(' A ');
    expect(oneChar.valid).toBe(false);
  });

  it('rejects display names exceeding max length', () => {
    const tooLong = validateDisplayName('A'.repeat(DISPLAY_NAME_MAX_LENGTH + 1));
    expect(tooLong.valid).toBe(false);
    expect(tooLong.error).toContain(String(DISPLAY_NAME_MAX_LENGTH));
  });

  it('rejects unsafe characters and HTML/control payloads', () => {
    expect(validateDisplayName('<script>alert(1)</script>').valid).toBe(false);
    expect(validateDisplayName('Player@Home').valid).toBe(false);
    expect(validateDisplayName('Bad\nName').valid).toBe(false);
  });
});
