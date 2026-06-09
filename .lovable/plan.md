## Goal

Fix the Chat tab so the AI stops replying "I cannot access uploaded documents." The AI must (a) always receive document text directly when the user attaches a file, and (b) automatically receive the top matching chunks from the course library (RAG) when a course is selected.

## Root cause

- The general **Chat** tab calls `ai-chat`, which only injects course document **titles** into the prompt — never the actual text or RAG chunks. The system prompt also tells the model to refuse non-Mijedu topics, which the model rationalises as "I can't read your file."
- There is **no ad-hoc file attachment** in the Chat tab. The Librarian tab does RAG via `librarian-chat`, but that pipeline isn't wired into Chat.
- Two prompts contain wording the model echoes back as "I don't have the ability to access files."

## Changes

### 1. `supabase/functions/ai-chat/index.ts` — add real RAG + accept attached text
- Remove all "cannot access files" language from `SYSTEM_PROMPT`. Replace with: "When the user attaches a document or selects a course, the relevant text is provided to you in this conversation. Always answer from it. Never claim you cannot read files."
- Accept new body fields: `attachedText?: string`, `attachedName?: string`.
- When `courseId` present: call Lovable AI embeddings (`google/gemini-embedding-001`) on the query, then `supabase.rpc('match_library_chunks', { p_course_id, p_query_embedding, p_match_count: 5 })`, and inject the chunks into the system prompt under `SHARED COURSE KNOWLEDGE:`.
- When `attachedText` present: prepend a user message: `` `Here is the document the user uploaded ("${attachedName}"):\n\n${truncated}\n\nUser question: ${query}` `` (truncate to ~30k chars to stay under token limits).
- Keep the streaming response shape unchanged.

### 2. New edge function `supabase/functions/extract-document/index.ts`
- POST `{ fileUrl, fileName }` → `{ text }`.
- Download the file (must be a Supabase Storage URL the user can read).
- Detect by extension: `.pdf` → `pdf-parse` (npm), `.docx` → `mammoth` (npm), `.txt`/`.md` → UTF-8 decode. Reject others with 400.
- Cap response text at 60k chars; trim whitespace.
- JWT verified (same pattern as `ai-chat`). Add to `supabase/config.toml` with `verify_jwt = true`.

### 3. `src/hooks/useAIChat.ts`
- `sendMessage(query, courseId, attached?: { text: string; name: string })`.
- Forward `attachedText`/`attachedName` to `ai-chat`.
- Skip the response cache when an attachment is present (each doc is unique).

### 4. `src/components/ai/ChatInterface.tsx`
- Add a paperclip button next to the send button. Accept `.pdf,.docx,.txt,.md` (≤10MB).
- On select: upload to existing `post-media` bucket under `userId/chat-attachments/<timestamp>-<name>`, get a signed URL, POST to `extract-document`, store `{ text, name }` in local state, show a small chip ("📎 filename.pdf — ready").
- Pass `attached` to `sendMessage`. Clear chip after send.
- Show toast on extract failure.

### 5. `supabase/functions/librarian-chat/index.ts`
- Tighten the system prompt to drop "if knowledge is insufficient" hedging that the model paraphrases as "I cannot access." Replace with: "The SHARED COURSE KNOWLEDGE below was extracted from the student's uploaded documents. Always answer from it. Never say you cannot read files."

## Out of scope
- Re-ingesting old documents (embeddings already migrated to `gemini-embedding-001` last turn).
- Changing the Librarian upload pipeline — it already chunks + embeds correctly.
- Admin-only bulk course ingestion UI.

## Files
- **New:** `supabase/functions/extract-document/index.ts`
- **Edited:** `supabase/functions/ai-chat/index.ts`, `supabase/functions/librarian-chat/index.ts`, `supabase/config.toml`, `src/hooks/useAIChat.ts`, `src/components/ai/ChatInterface.tsx`

## Verification
1. Open Chat, attach a PDF, ask "what's in the document I uploaded" → AI summarises the actual content.
2. Select a course in Chat → ask a content question → AI cites `[Source N]` from `match_library_chunks` results.
3. Confirm the AI never replies with "I cannot access" wording.
