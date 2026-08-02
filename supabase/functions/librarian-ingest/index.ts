import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import { extractText, getDocumentProxy } from 'https://esm.sh/unpdf@0.12.1';
import mammoth from 'npm:mammoth@1.8.0';


import { corsHeaders } from '../_shared/cors.ts';

const AI_GATEWAY = 'https://ai.gateway.lovable.dev/v1';
const EMBED_MODEL = 'openai/text-embedding-3-small';
const EMBED_DIMENSIONS = 768;
const READ_MODEL = 'google/gemini-2.5-flash';
// Server-side guards (the frontend `accept` attribute is bypassable).
const MAX_BYTES = 25 * 1024 * 1024;
const ALLOWED_EXT = ['pdf', 'docx', 'doc', 'txt', 'md'];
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

    const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
    if (!LOVABLE_API_KEY) return json({ error: 'AI not configured' }, 500);

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );
    const { data: { user } } = await supabase.auth.getUser(authHeader.replace('Bearer ', ''));
    if (!user) return json({ error: 'Unauthorized' }, 401);

    const body = await req.json();
    const courseId = body.course_id ?? body.courseId;
    const fileUrl = body.file_url ?? body.fileUrl;
    const title = body.title;
    const mimeType: string = body.mime_type ?? body.mimeType ?? '';
    if (!courseId || !fileUrl || !title) return json({ error: 'course_id, file_url, title required' }, 400);
    if (!isAllowedStorageUrl(fileUrl)) return json({ error: 'file_url must be a Supabase Storage URL for this project' }, 400);

    // Download file
    const fileResp = await fetch(fileUrl);
    if (!fileResp.ok) return json({ error: 'Could not fetch file' }, 400);
    const declaredSize = Number(fileResp.headers.get('content-length') || 0);
    if (declaredSize > MAX_BYTES) return json({ error: 'File too large (max 25MB).' }, 400);
    const fileBuffer = new Uint8Array(await fileResp.arrayBuffer());
    if (fileBuffer.byteLength > MAX_BYTES) return json({ error: 'File too large (max 25MB).' }, 400);

    // Detect type from mime or title extension
    const ext = (title.toLowerCase().match(/\.(pdf|docx|doc|txt|md)$/)?.[1]) ||
                (mimeType.includes('pdf') ? 'pdf'
                 : mimeType.includes('word') ? 'docx'
                 : mimeType.includes('markdown') ? 'md'
                 : mimeType.includes('text') ? 'txt' : 'pdf');

    if (!ALLOWED_EXT.includes(ext)) {
      return json({ error: 'Unsupported file type. Use PDF, DOCX, DOC, TXT or MD.' }, 400);
    }

    // Hash
    const hashBuf = await crypto.subtle.digest('SHA-256', fileBuffer);
    const fileHash = Array.from(new Uint8Array(hashBuf)).map(b => b.toString(16).padStart(2, '0')).join('');

    // Exact-duplicate check
    const { data: dupe } = await supabase
      .from('library_documents')
      .select('id, title, status')
      .eq('course_id', courseId).eq('file_hash', fileHash).maybeSingle();
    if (dupe && dupe.status !== 'failed') return json({ status: 'duplicate', existing: dupe });

    // Title-similarity check
    const { data: existingDocs } = await supabase
      .from('library_documents')
      .select('id, title')
      .eq('course_id', courseId)
      .eq('status', 'ready');

    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const newTitleNorm = norm(title);
    const similar = (existingDocs || []).find((d: any) => {
      const t = norm(d.title);
      if (!t || !newTitleNorm) return false;
      const a = new Set(t.split(' '));
      const b = new Set(newTitleNorm.split(' '));
      const inter = [...a].filter(x => b.has(x)).length;
      const union = new Set([...a, ...b]).size;
      return union > 0 && inter / union > 0.85;
    });
    if (similar) return json({ status: 'duplicate', existing: similar });

    // Insert pending document row, or retry a previously failed exact duplicate
    let docRow: { id: string };
    if (dupe?.status === 'failed') {
      const { data: retried, error: retryErr } = await supabase
        .from('library_documents')
        .update({
          file_url: fileUrl,
          title,
          status: 'pending',
          error_message: null,
          summary: null,
          token_count: null,
        })
        .eq('id', dupe.id)
        .select('id')
        .single();
      if (retryErr || !retried) return json({ error: retryErr?.message || 'Could not retry failed document' }, 500);

      const { error: deleteChunksErr } = await supabase.from('library_chunks').delete().eq('document_id', dupe.id);
      if (deleteChunksErr) return json({ error: deleteChunksErr.message }, 500);
      docRow = retried;
    } else {
      const { data: inserted, error: insErr } = await supabase
        .from('library_documents')
        .insert({
          course_id: courseId, uploaded_by: user.id, file_url: fileUrl,
          file_hash: fileHash, title, status: 'pending',
        }).select('id').single();
      if (insErr || !inserted) return json({ error: insErr?.message || 'Could not create document row' }, 500);
      docRow = inserted;
    }

    // Extract text — branch by type using Deno-compatible libs
    let fullText = '';
    try {
      if (ext === 'txt' || ext === 'md') {
        fullText = new TextDecoder().decode(fileBuffer);
      } else if (ext === 'docx' || ext === 'doc') {
        const result = await mammoth.extractRawText({ buffer: fileBuffer });
        fullText = result.value || '';
      } else {
        // PDF
        const pdf = await getDocumentProxy(fileBuffer);
        const { text } = await extractText(pdf, { mergePages: true });
        fullText = Array.isArray(text) ? text.join('\n') : text;
      }
    } catch (extractErr: any) {
      const msg = extractErr?.message || 'Could not parse document';
      await supabase.from('library_documents').update({ status: 'failed', error_message: msg.slice(0, 500) }).eq('id', docRow.id);
      return json({ error: 'Extraction failed', details: msg }, 500);
    }

    if (!fullText || fullText.trim().length < 20) {
      await supabase.from('library_documents').update({ status: 'failed', error_message: 'No text extracted' }).eq('id', docRow.id);
      return json({ error: 'No text could be extracted from this document' }, 400);
    }

    // Cap at 60k chars to stay within embedding budgets
    fullText = fullText.slice(0, 60000);

    // Optional summary via AI (best-effort, non-blocking failure)
    let summary: string | null = null;
    try {
      const sumResp = await fetch(`${AI_GATEWAY}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Lovable-API-Key': LOVABLE_API_KEY },
        body: JSON.stringify({
          model: READ_MODEL,
          messages: [
            { role: 'system', content: 'Write a concise 200-word summary of the document.' },
            { role: 'user', content: fullText.slice(0, 12000) },
          ],
        }),
      });
      if (sumResp.ok) {
        const j = await sumResp.json();
        summary = j.choices?.[0]?.message?.content || null;
      }
    } catch { /* ignore */ }

    // Chunk ~1000 chars with 100 overlap
    const chunks = chunkText(fullText, 1200, 150);

    // Embed in batches of 16
    const rows: any[] = [];
    for (let i = 0; i < chunks.length; i += 16) {
      const batch = chunks.slice(i, i + 16);
      const embResp = await fetch(`${AI_GATEWAY}/embeddings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Lovable-API-Key': LOVABLE_API_KEY },
        body: JSON.stringify({ model: EMBED_MODEL, input: batch, dimensions: EMBED_DIMENSIONS }),
      });
      if (!embResp.ok) {
        const errTxt = await embResp.text();
        await supabase.from('library_documents').update({ status: 'failed', error_message: errTxt.slice(0, 500) }).eq('id', docRow.id);
        return json({ error: 'Embedding failed' }, 500);
      }
      const embJson = await embResp.json();
      embJson.data.forEach((d: any, idx: number) => {
        rows.push({
          document_id: docRow.id,
          course_id: courseId,
          chunk_index: i + idx,
          content: batch[idx],
          embedding: d.embedding,
        });
      });
    }

    if (rows.length) {
      const { error: chErr } = await supabase.from('library_chunks').insert(rows);
      if (chErr) {
        await supabase.from('library_documents').update({ status: 'failed', error_message: chErr.message }).eq('id', docRow.id);
        return json({ error: chErr.message }, 500);
      }
    }

    await supabase.from('library_documents').update({
      status: 'ready', summary: summary || null, token_count: chunks.length,
    }).eq('id', docRow.id);

    return json({ status: 'ready', document_id: docRow.id, chunks: rows.length });
  } catch (e: any) {
    return json({ error: e?.message || 'Server error' }, 500);
  }
});

function chunkText(txt: string, size: number, overlap: number): string[] {
  if (!txt) return [];
  const out: string[] = [];
  let i = 0;
  while (i < txt.length) {
    out.push(txt.slice(i, i + size));
    i += size - overlap;
  }
  return out.filter((c) => c.trim().length > 50);
}

function base64Encode(bytes: Uint8Array): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}
