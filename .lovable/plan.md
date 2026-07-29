## Goal

Every upload button in the app should open the device's full native file browser (any folder, external storage, cloud drives), instead of a narrow media/recents picker. Validation moves to (or is reinforced on) the backend.

## Uploads found in the app

| Screen / component | Today | Change |
|---|---|---|
| `portal/StudentIdCapture` | `accept="image/*"` + `capture="environment"` (forces camera) | Remove `capture`; split into two buttons: "Take photo" (keeps `capture`) and "Upload file" (broad picker) |
| `lib/avatarPicker` (profile pictures) | Native Capacitor camera prompt / web `accept` list | Keep native prompt, but broaden web fallback accept to `image/*` and add a "Browse files" path with no narrow filter |
| `MediaUploader` | narrow MIME list | Broad accept (`image/*,video/*,audio/*,application/pdf`), add `multiple` |
| `CreatePostModal` | narrow MIME list | Same as above + `multiple` for galleries |
| `StoryCreatorModal` | narrow image/video list | `image/*,video/*` |
| `ai/ChatInterface`, `ai/CourseManager`, `librarian/Librarian` | narrow extension lists | Broad doc accept (`image/*,application/pdf,.doc,.docx,.txt,.md,.csv`), `multiple` on chat attachments |
| `SupportChat` | already multiple, narrow-ish accept | Broaden accept |
| `VerificationGate` | 4-type list | `image/*,application/pdf` |
| `shop/ProductForm`, `brand/BrandProducts`, `gatekeeper/BannersSection` | `image/*` (fine) | Add `multiple` where a gallery is supported (product/brand images) |
| `RosterUploader`, `CorporateWhitelistSection` | `.csv,.xlsx,.xls` | Genuine single-format need — keep, but widen to `.csv,.xlsx,.xls,text/csv,application/vnd.ms-excel,...` so Android's file browser doesn't grey out valid files |

Note: on Android WebView, extension-only `accept` values (`.docx`, `.xls`) frequently grey out files in the system picker. Wherever a filter is kept, MIME types will be paired with extensions.

## Shared helper

Add `src/lib/uploadAccept.ts` exporting broad, named accept presets (`ANY`, `IMAGES`, `MEDIA`, `DOCUMENTS`, `SPREADSHEETS`) plus a `validateFiles(files, {maxBytes, kinds})` helper so each component validates real MIME/size after selection and shows a toast instead of relying on the picker filter.

## Multi-file support

`multiple` added where the flow already loops or can be made to loop: post media, story media (first file used, rest queued), support chat attachments, chat/course document uploads, product and brand galleries. Single-file flows (avatar, student ID, roster CSV) stay single.

## Backend validation

Storage buckets and the ingest/extract edge functions get explicit server-side checks:
- `supabase/functions/librarian-ingest` and `extract-document`: reject files over size limit and unsupported MIME with a clear 400.
- Storage bucket configs: set `allowed_mime_types` and `file_size_limit` on `post-media`, `banners`, `course-documents` via migration so a bypassed frontend still fails safely.

## Security findings

1. **Function search path mutable** — migration running `ALTER FUNCTION ... SET search_path = public` for every flagged `public` function.
2. **Leaked password protection disabled** — this is a Supabase Auth dashboard toggle, not code. I'll point you to the exact setting (Authentication → Policies → leaked password protection) since it can't be flipped from a migration.

## Technical notes

- No `capture` attribute anywhere except a dedicated, clearly labelled "Take photo" button (Student ID capture only).
- Capacitor: keep `CameraSource.Prompt` for avatars so Android still offers Camera/Gallery; the new "Browse files" option uses the plain input so users reach Drive/Downloads/SD card.
- No changes to auth, routing, or data models.
