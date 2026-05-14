## Goal

Make the Librarian search-by-Course-Code, save chosen courses to a per-user "My Projects" list, and replace the old Projects tab with that list (which deep-links back into the Librarian chat).

## Database (migration)

New table `user_library_courses` to track which library courses each student has saved:

```text
user_library_courses
  id uuid pk
  user_id uuid (auth.users.id)
  course_id uuid -> library_courses.id
  created_at timestamptz default now()
  unique (user_id, course_id)
```

RLS: each user can select/insert/delete their own rows.

`library_courses.course_code` already exists; add a case-insensitive uniqueness helper:
- index `lower(course_code)` for fast lookup (not unique — codes can legitimately repeat across tribes/programs).

## Librarian search form (`src/components/librarian/Librarian.tsx`)

Replace the current multi-field "Open Course Brain" form with a 2-mode search panel:

1. **Search by code** (default): single `Course Code` input + Search button.
   - On submit, query `library_courses` where `lower(course_code) = lower(input)`.
   - 0 results → show inline "No course found for `<CODE>`. Create it?" with a "Create new course" button that opens the full-detail form (Tribe, Program, Year, Semester, Course Name, Course Code).
   - 1 result → result card: course name, tribe, program, year/semester, and primary `Add to My Projects` button.
   - 2+ results → list of result cards, each with `Add to My Projects`.
2. **Create flow** (revealed when none found, or via a small "Can't find it? Create" link): existing full-detail form, now also requiring `course_code`. Reuses `librarian-courses` edge function (extended to accept `course_code`).

After Add or Create succeeds:
- Insert into `user_library_courses` (idempotent on unique).
- Toast "Added to your Projects".
- Switch the AIAssistant tab to `courses` (Projects) — implemented by lifting `setActiveTab` via a callback prop or a `window.dispatchEvent('switch-ai-tab','courses')` listener in `AIAssistant.tsx`.

The existing in-Librarian course chat view stays as-is — it remains reachable from Projects.

## Projects tab (`src/components/ai/CourseManager.tsx` → rewrite as `LibraryProjects.tsx`)

Replace contents of the `courses` tab in `src/pages/AIAssistant.tsx` with a new `LibraryProjects` component:

- Lists rows from `user_library_courses` joined with `library_courses` for the signed-in user.
- Each card shows: course name, code badge, tribe • program • Y{n} S{n}, document count from `library_documents`.
- Primary action `Open Chat` → switches to the `librarian` tab and opens that course brain (via shared state lifted into `AIAssistant.tsx`, or a `select-library-course` event the Librarian listens for to skip its search form and load the course directly).
- Secondary action `Remove` → deletes the `user_library_courses` row only (does not touch the shared brain).
- Empty state: "No saved courses yet. Search the Librarian by course code to add one."

`useCourses` and the old `course_documents`-based flow are removed from this tab. (We can leave the underlying table untouched for now — just no longer surfaced here.)

## Edge function changes

`supabase/functions/librarian-courses/index.ts`:
- Accept optional `course_code`.
- Add a `mode: 'search'` branch: `{ mode: 'search', course_code }` → returns `{ courses: [...] }` (case-insensitive match).
- Existing upsert path stores `course_code` when provided.

(Client can also query `library_courses` directly via supabase-js since RLS already allows authenticated select; the edge function path is only kept for symmetry with the existing create call.)

## Tab wiring (`src/pages/AIAssistant.tsx`)

- Lift `activeTab` and `selectedLibraryCourseId` state.
- Pass `onCourseAdded={() => { setSelectedLibraryCourseId(id); setActiveTab('courses'); }}` to Librarian's search panel.
- Pass `onOpenChat={(course) => { setSelectedLibraryCourseId(course.id); setActiveTab('librarian'); }}` to LibraryProjects.
- Librarian reads `selectedLibraryCourseId` prop and, if set, skips the search form and renders the chat view directly.

## Files

Create:
- `supabase/migrations/<ts>_user_library_courses.sql`
- `src/components/librarian/LibraryProjects.tsx`

Edit:
- `src/components/librarian/Librarian.tsx` (new search-by-code UI, accepts `initialCourseId`)
- `src/pages/AIAssistant.tsx` (lift state, swap Projects content)
- `supabase/functions/librarian-courses/index.ts` (search mode + course_code)

Remove from this tab (file kept untouched on disk for now):
- `src/components/ai/CourseManager.tsx` reference in AIAssistant.tsx
