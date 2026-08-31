// Shared CORS helper for Mijedu edge functions.
//
// Browser callers come from several origins: production web, Cloudflare Pages
// (Capacitor), Lovable preview/published domains, local dev, and the native
// Android webview (capacitor:// / http://localhost). Anything not recognised
// gets an empty `Access-Control-Allow-Origin` so the browser blocks it.

export const ALLOWED_ORIGINS = [
  'https://mijedu.vercel.app', // web (production)
  'https://mijedumw.pages.dev', // Capacitor / Cloudflare Pages
  'http://localhost:8080', // npm run dev
  'http://localhost:5173', // Vite dev fallback
  'capacitor://localhost', // Android native webview
  'ionic://localhost',
] as const;

// Wildcard families: Lovable preview/published apps, Vercel previews,
// Cloudflare Pages previews and any localhost port.
const ALLOWED_PATTERNS: RegExp[] = [
  /^https:\/\/([a-z0-9-]+\.)*lovable\.app$/i,
  /^https:\/\/([a-z0-9-]+\.)*lovableproject\.com$/i,
  /^https:\/\/([a-z0-9-]+\.)*lovable\.dev$/i,
  /^https:\/\/([a-z0-9-]+\.)*vercel\.app$/i,
  /^https:\/\/([a-z0-9-]+\.)*pages\.dev$/i,
  /^http:\/\/localhost(:\d+)?$/i,
  /^http:\/\/127\.0\.0\.1(:\d+)?$/i,
];

export function isAllowedOrigin(origin: string): boolean {
  if (!origin) return false;
  if ((ALLOWED_ORIGINS as readonly string[]).includes(origin)) return true;
  return ALLOWED_PATTERNS.some((re) => re.test(origin));
}

const BASE_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
  'Access-Control-Expose-Headers': 'X-Daily-Remaining',
  Vary: 'Origin',
};

export function corsHeaders(req?: Request): Record<string, string> {
  const origin = req?.headers.get('origin') ?? '';
  return {
    ...BASE_HEADERS,
    // Fall back to '*' for non-browser callers (no Origin header at all).
    'Access-Control-Allow-Origin': isAllowedOrigin(origin) ? origin : (origin ? '' : '*'),
  };
}
