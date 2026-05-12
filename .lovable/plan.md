# Plan: Theme Toggle Relocation + MIJEDU Librarian AI

## Part 1 — Theme Toggle in Settings Profile

Move the existing `ThemeToggle` (currently in `AppSidebar`) into the Profile section of the Settings page, right alongside name/avatar/password controls.

- Edit `src/components/settings/ProfileSection.tsx`: add an "Appearance" row showing the inline `ThemeToggle` (Light / Dark / System) inside the same card as profile fields.
- Remove the toggle from `AppSidebar.tsx` (single source of truth = Settings).
- No new dependencies; `next-themes` already wired in `App.tsx`.

## Part 2 — MIJEDU Librarian AI

Replace the current "Projects/Courses" tab in `AIAssistant` with a **Librarian** experience: students upload PDFs that are read by Gemini, embedded with pgvector, and shared across everyone enrolled in the same Tribe → Program → Year → Semester → Course. Chat then answers using shared knowledge + Gemini Google Search grounding.

### A. Database (single migration)

Enable extensions and reshape the existing stub tables:

- `CREATE EXTENSION pgvector` (if not present).
- Reshape **`library_courses`**: keep `(tribe, program, year, semester, course_name)` with a UNIQUE index — this is the "shared brain" key.
- Reshape **`academic_legacy_docs`** → rename concept to documents:
  - `course_id uuid → library_courses(id)`, `uploaded_by`, `file_url`, `file_hash text`, `title text`, `summary text`, `token_count int`, `status text` (`pending|ready|duplicate|failed`), `created_at`.
  - UNIQUE on `(course_id, file_hash)` to block exact duplicates.
- New **`library_chunks`**: `(id, document_id, course_id, chunk_index, content text, embedding vector(768))` with an IVFFlat cosine index for fast similarity search.
- New **`library_chats`** + **`library_messages`** for per-user chat history scoped to a course.
- RPC **`match_library_chunks(course_id, query_embedding, match_count)`** returning top-k chunks by cosine distance.
- RLS: any verified student can `SELECT/INSERT` courses, documents, and chunks; only the uploader or admin can delete a document. Chat rows are private to the user.

### B. Edge Functions (3 new)

1. **`librarian-ingest`** — receives `{ courseRef, fileUrl, title }`.
   - Computes SHA-256 hash → if exact duplicate, mark `duplicate` and exit.
   - Downloads the PDF, sends it inline to **Gemini 2.0 Flash** (`google/gemini-2.5-flash` via Lovable AI Gateway) to extract clean text + a 200-word summary + suggested canonical title.
   - Title-similarity check: embed the new title and run `match_library_chunks` against existing document summaries in the same course; if cosine similarity > 0.9, mark as `duplicate` (keeps the older one) OR `replaced` (newer wins) based on token_count.
   - Otherwise: chunks the text (~1000 tokens), embeds each chunk via Gemini embeddings (`text-embedding-004`, 768-dim), bulk-inserts into `library_chunks`, sets document `status='ready'`.
2. **`librarian-chat`** — receives `{ courseId, query, history }`.
   - Embeds the query, calls `match_library_chunks` (top 6).
   - Streams a Gemini answer using retrieved chunks as context, with the **`google_search`** tool enabled so the model can pull live academic references when context is thin. Citations returned alongside text deltas.
3. **`librarian-courses`** — small helper to upsert a `library_courses` row from the form and return its id.

All functions: CORS, JWT-validated session, Zod input validation, surface 402/429 errors as toasts.

### C. Frontend

Replace `src/pages/AIAssistant.tsx` Projects tab with a **Librarian** tab containing:

- **`LibrarianForm`** (`src/components/librarian/LibrarianForm.tsx`): selects for Tribe (from `tribes`), Program, Year (1–6), Semester (1–2), Course Name → "Open Course Brain" button calls `librarian-courses`.
- **`LibrarianCourseView`**: 
  - **Documents panel** — list of shared course docs (title, uploader nickname, status pill: ready / pending / duplicate). Drag-and-drop / file picker uploads PDF to `course-documents` bucket then calls `librarian-ingest`. Toast on duplicate detection ("Already in the brain — kept the existing copy").
  - **Chat panel** — reuses the existing streaming pattern from `useAIChat` but pointed at `librarian-chat`. Renders markdown answers + an inline "Sources" section listing chunk excerpts and any web citations.
- Tab label changes from "Projects" → "Librarian" with a Book icon.
- Hook `useLibrarian` wraps course resolution, document list (with realtime subscription on `library_documents` filtered by `course_id`), and upload progress.

### D. Storage

Reuse existing `course-documents` bucket. Path convention: `library/{course_id}/{user_id}/{timestamp}-{filename}.pdf`. Keep bucket private; ingest function uses signed URL to fetch.

### E. Out of Scope (this plan)

- OCR for scanned PDFs (Gemini handles text PDFs natively; scanned docs deferred).
- Per-document admin moderation queue (any verified student can contribute as agreed).
- Migrating existing `course_documents` rows — that table stays as-is for the older AI feature; Librarian is a parallel system on `library_*`.

## Files

**New**
- `supabase/migrations/<ts>_librarian.sql`
- `supabase/functions/librarian-ingest/index.ts`
- `supabase/functions/librarian-chat/index.ts`
- `supabase/functions/librarian-courses/index.ts`
- `src/components/librarian/LibrarianForm.tsx`
- `src/components/librarian/LibrarianCourseView.tsx`
- `src/components/librarian/DocumentList.tsx`
- `src/components/librarian/LibrarianChat.tsx`
- `src/hooks/useLibrarian.ts`

**Edited**
- `src/components/settings/ProfileSection.tsx` (add ThemeToggle row)
- `src/components/AppSidebar.tsx` (remove ThemeToggle)
- `src/pages/AIAssistant.tsx` (swap Projects tab → Librarian)

No new npm packages required (uses Lovable AI Gateway + existing Supabase client).
