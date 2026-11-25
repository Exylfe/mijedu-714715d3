import { describe, it, expect } from 'vitest';
import { validatePassword, validateNickname, cleanStudentId, STEPS } from '@/lib/signupValidation';

describe('sign-up rules', () => {
  it('rejects passwords shorter than 6 characters', () => {
    expect(validatePassword('12345', '12345')).toBe('Password must be at least 6 characters');
    expect(validatePassword('123456', '123456')).toBeNull();
  });
  it('requires matching password confirmation', () => {
    expect(validatePassword('abcdef', 'abcdeg')).toBe('Passwords do not match');
  });
  it('requires nickname of 2-32 characters', () => {
    expect(validateNickname('a')).not.toBeNull();
    expect(validateNickname('ab')).toBeNull();
    expect(validateNickname('x'.repeat(33))).not.toBeNull();
  });
  it('uppercases and strips spaces from Student IDs', () => {
    expect(cleanStudentId(' abc 123 ')).toBe('ABC123');
  });
  it('brand and media flows skip student-only steps', () => {
    expect(STEPS.brand).not.toContain('Student ID');
    expect(STEPS.media).not.toContain('College');
  });
});
