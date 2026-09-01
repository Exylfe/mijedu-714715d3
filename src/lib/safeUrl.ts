/**
 * URL safety helpers.
 *
 * User-supplied links (profile website, product buy links, story/banner links,
 * promoted post targets) must never be rendered as an anchor href without a
 * scheme allow-list — a `javascript:` / `data:` / `vbscript:` URI would execute
 * in the clicking user's session.
 */

const ALLOWED_PROTOCOLS = ['http:', 'https:'];

/** True only for well-formed http(s) URLs. */
export function isSafeUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return ALLOWED_PROTOCOLS.includes(parsed.protocol.toLowerCase());
  } catch {
    return false;
  }
}

/** Returns the URL when safe, otherwise `undefined` (so no href is rendered). */
export function safeUrl(value: unknown): string | undefined {
  return isSafeUrl(value) ? value.trim() : undefined;
}

/**
 * Normalizes user input on the write path: adds `https://` to bare domains and
 * rejects anything that is not http(s). Returns `null` when unusable.
 */
export function normalizeUrlInput(value: string | null | undefined): string | null {
  const trimmed = (value || '').trim();
  if (!trimmed) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return isSafeUrl(withScheme) ? withScheme : null;
}
