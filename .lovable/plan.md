## Plan: Nickname, Admin Card Layout, Persistent Chat History

### 1. Signup — Add Nickname field
- **`src/components/portal/StudentTab.tsx`**: Add `nickname` input between Password and Campus/College. Required field. Pass it through `auth.signUp` metadata as `nickname` (overriding the auto-generated `tribe_studentid` value). Keep Student ID field for verification.
- The existing `handle_new_user()` trigger already prefers `raw_user_meta_data->>'nickname'` → no DB function change needed.

### 2. Student ID privacy
- `profiles.student_id_number` already exists. Tighten RLS: only `is_admin(auth.uid())` can SELECT `student_id_number` of others; the owner can see their own. Since column-level RLS is hard in PostgREST, approach:
  - Add a SECURITY DEFINER RPC `admin_get_student_id(_user_id uuid)` returning the ID only when caller is `tribe_admin` (same tribe) or `super_admin`.
  - Update `MembersSection`/`MemberCard` (Gatekeeper) to fetch student ID via this RPC on demand (e.g. an "Reveal ID" button), and remove `student_id_number` from the default SELECT used in non-admin views.
- Audit frontend: ensure no public surface (PostCard, ChatInterface, profile pages) shows `student_id_number`. Replace any such display with `nickname`.

### 3. Gatekeeper card layout fix
- **`src/components/gatekeeper/MemberCard.tsx`**: Restructure to:
  ```
  [avatar] [min-w-0 flex-1 truncate name/tribe/date] [shrink-0 fixed-width badge+role controls]
  ```
  Apply `min-w-0` + `truncate` on the text column, `flex-shrink-0` on the right cluster. Test both short and long names.

### 4 + 5. Persistent chat history
**Database migration** (new tables):
```sql
CREATE TYPE chat_type AS ENUM ('general','librarian');
CREATE TYPE chat_sender AS ENUM ('user','ai');

CREATE TABLE public.chats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type chat_type NOT NULL,
  course_id uuid REFERENCES public.library_courses(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'New chat',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.chats(user_id, type, updated_at DESC);
CREATE UNIQUE INDEX chats_user_course_unique ON public.chats(user_id, course_id)
  WHERE type = 'librarian';

CREATE TABLE public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id uuid NOT NULL REFERENCES public.chats(id) ON DELETE CASCADE,
  sender chat_sender NOT NULL,
  content text NOT NULL,
  attached_file_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.chat_messages(chat_id, created_at);
```
+ GRANTs to authenticated/service_role, RLS scoped to `auth.uid() = chats.user_id`, plus an `admin_get_student_id` RPC.

**Frontend**:
- **`src/components/ai/ChatInterface.tsx`** (General Chat tab): Replace single-thread state with a sidebar/dropdown of `chats` rows (type=general). New chat button creates row. On first user message, derive title from first 6-8 words. Rename + delete actions. Load messages from `chat_messages` on select.
- **`src/components/librarian/Librarian.tsx`**: When a course is opened, upsert a `chats` row (type=librarian, course_id). Persist Q&A to `chat_messages`. Load history on course open. Add delete-history button.
- Use `useAIChat` to keep streaming logic; wrap with persistence side-effects.

### Technical notes
- Existing `library_messages` table is per-document and not used as conversational history — leave intact.
- `handle_new_user()` already supports `nickname` metadata; no trigger change.
- Cascade deletes handled by `ON DELETE CASCADE` on `chat_messages.chat_id`.
- Migrations include GRANTs and RLS in the required order.

### Out of scope
- Re-architecting the librarian RAG pipeline (already fixed in previous turns).
- Removing `student_id_number` column (kept, just access-controlled).
