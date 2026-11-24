// Pure validation rules for the multi-step sign-up wizard.
export type AccountKind = 'student' | 'brand' | 'media';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const validateEmail = (v: string): string | null => {
  const t = v.trim();
  if (!t) return 'Enter your email address';
  if (t.length > 255 || !EMAIL_RE.test(t)) return 'Enter a valid email address';
  return null;
};

export const validatePassword = (pwd: string, confirm: string): string | null => {
  if (pwd.length < 6) return 'Password must be at least 6 characters';
  if (pwd.length > 72) return 'Password is too long';
  if (pwd !== confirm) return 'Passwords do not match';
  return null;
};

export const validateNickname = (v: string): string | null => {
  const t = v.trim();
  if (t.length < 2) return 'Nickname must be at least 2 characters';
  if (t.length > 32) return 'Nickname must be 32 characters or less';
  return null;
};

export const validateOrgName = (v: string): string | null => {
  const t = v.trim();
  if (t.length < 2) return 'Name must be at least 2 characters';
  if (t.length > 80) return 'Name must be 80 characters or less';
  return null;
};

export const cleanStudentId = (v: string) => v.trim().toUpperCase().replace(/\s+/g, '');

export const STEPS: Record<AccountKind, string[]> = {
  student: ['About you', 'College', 'Year of study', 'Student ID', 'Account security', 'Review'],
  brand: ['Organisation', 'Account security', 'Review'],
  media: ['Media hub', 'Account security', 'Review'],
};
