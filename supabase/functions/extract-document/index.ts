// Extract plain text from an uploaded document (PDF / DOCX / TXT / MD).
// POST { fileUrl: string, fileName: string } -> { text: string, chars: number }
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
// @ts-expect-error deno npm
import pdfParse from 'npm:pdf-parse@1.1.1';
// @ts-expect-error deno npm
import mammoth from 'npm:mammoth@1.8.0';

import { corsHeaders } from '../_shared/cors.ts';

const MAX_CHARS = 60_000;
// Server-side guard: the frontend `accept` attribute is only a hint and can be
// bypassed, so size/type are enforced here too.
const MAX_BYTES = 10 * 1024 * 1024;
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';

// SSRF guard: only allow fetching files from this project's own Supabase
// Storage (public URLs `/storage/v1/object/public/...` or signed URLs
// `/storage/v1/object/sign/...`). Blocks arbitrary hosts (metadata endpoints,
// internal services, external sites) that a client-supplied URL could point at.
function isAllowedStorageUrl(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl);
    const supabaseHost = new URL(SUPABASE_URL).hostname;
    return url.hostname === supabaseHost && url.pathname.startsWith('/storage/v1/object/');
  } catch {
    return false;
  }
}

Deno.serve(async (req) => {
  const headers = corsHeaders(req);
  if (req.method === 'OPTIONS') return new Response('ok', { headers });

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } });
  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return json({ error: 'Unauthorized' }, 401);

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );
    const { data: { user } } = await supabase.auth.getUser(authHeader.replace('Bearer ', ''));
    if (!user) return json({ error: 'Unauthorized' }, 401);

    const { fileUrl, fileName } = await req.json();
    if (!fileUrl || !fileName) return json({ error: 'fileUrl and fileName required' }, 400);
    if (!isAllowedStorageUrl(fileUrl)) return json({ error: 'fileUrl must be a Supabase Storage URL for this project' }, 400);

    const lower = String(fileName).toLowerCase();
    const ext = lower.split('.').pop() || '';
    if (!['pdf', 'docx', 'txt', 'md'].includes(ext)) {
      return json({ error: 'Unsupported file type. Use PDF, DOCX, TXT or MD.' }, 400);
    }

    const fileResp = await fetch(fileUrl);
    if (!fileResp.ok) return json({ error: 'Could not download file' }, 400);
    const declaredSize = Number(fileResp.headers.get('content-length') || 0);
    if (declaredSize > MAX_BYTES) return json({ error: 'File too large (max 10MB).' }, 400);
    const buf = new Uint8Array(await fileResp.arrayBuffer());
    if (buf.byteLength > MAX_BYTES) return json({ error: 'File too large (max 10MB).' }, 400);

    let text = '';
    try {
      if (ext === 'pdf') {
        const parsed = await pdfParse(buf);
        text = parsed.text || '';
      } else if (ext === 'docx') {
        const { value } = await mammoth.extractRawText({ buffer: buf });
        text = value || '';
      } else {
        text = new TextDecoder().decode(buf);
      }
    } catch (e: any) {
      console.error('parse error', e);
      return json({ error: `Could not read ${ext.toUpperCase()} file: ${e?.message || 'parse failed'}` }, 422);
    }

    // eslint-disable-next-line no-control-regex -- strip NUL bytes from parsed document text
    text = text.replace(/\u0000/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    const truncated = text.length > MAX_CHARS;
    if (truncated) text = text.slice(0, MAX_CHARS);

    return json({ text, chars: text.length, truncated });
  } catch (e: any) {
    return json({ error: e?.message || 'Server error' }, 500);
  }
});
