/**
 * Public-safe identity helpers for chat / group surfaces.
 * Users are identified ONLY by their nickname and a deterministic gradient
 * avatar seeded from their user_id. We never expose email or real name.
 */

const PALETTE = [
  ['#a855f7', '#ec4899'], // purple → pink
  ['#6366f1', '#a855f7'], // indigo → purple
  ['#ec4899', '#f43f5e'], // pink → rose
  ['#d946ef', '#7c3aed'], // fuchsia → violet
  ['#8b5cf6', '#6366f1'], // violet → indigo
  ['#0ea5e9', '#6366f1'], // sky → indigo
  ['#10b981', '#14b8a6'], // emerald → teal
  ['#f59e0b', '#ec4899'], // amber → pink
];

function hash(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function avatarGradient(seed: string): string {
  const [a, b] = PALETTE[hash(seed || 'mijedu') % PALETTE.length];
  return `linear-gradient(135deg, ${a}, ${b})`;
}

export function publicInitials(nickname?: string | null): string {
  if (!nickname) return '?';
  const parts = nickname.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function publicHandle(nickname?: string | null): string {
  return (nickname?.trim() || 'Student');
}
