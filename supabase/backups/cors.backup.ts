// Shared CORS helper for Mijedu edge functions.
//
// Only known Mijedu origins may read responses from the browser. Unknown
// origins get an empty `Access-Control-Allow-Origin`, so the browser blocks
// the response; server-to-server callers (curl, other services) are not
// affected because they never enforce CORS.
//
// Add a new deployment origin here (e.g. a preview domain) when needed.
export const ALLOWED_ORIGINS = [
  'https://mijedu.vercel.app', // web (production)
  'https://mijedumw.pages.dev', // Capacitor / Cloudflare Pages
  'http://localhost:8080', // npm run dev
  'http://localhost:5173', // Vite dev fallback
] as const;

const BASE_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
  Vary: 'Origin',
};

export function corsHeaders(req?: Request): Record<string, string> {
  const origin = req?.headers.get('origin') ?? '';
  const allowOrigin = (ALLOWED_ORIGINS as readonly string[]).includes(origin) ? origin : '';
  return {
    ...BASE_HEADERS,
    'Access-Control-Allow-Origin': allowOrigin,
  };
}
