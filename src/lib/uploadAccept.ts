/**
 * Shared `accept` presets for file inputs.
 *
 * Goal: every upload button should open the device's FULL native file browser
 * (internal storage, SD card, Downloads, Drive / cloud providers) instead of a
 * narrow "recent media" picker.
 *
 * Rules applied across the app:
 *  - Keep filters as broad as possible; prefer wildcards over long MIME lists.
 *  - Always pair extensions with MIME types — Android's WebView greys out valid
 *    files when only extensions (".docx") are supplied.
 *  - Never use the `capture` attribute except on an explicit "Take photo" button.
 *  - Treat `accept` as a convenience hint only: real validation happens after
 *    selection (below) and again on the server / storage bucket.
 */

/** No restriction at all — full file browser. */
export const ACCEPT_ANY = '';

/** Any image the device can produce, including HEIC/HEIF from iPhones. */
export const ACCEPT_IMAGES = 'image/*,.jpg,.jpeg,.png,.webp,.gif,.heic,.heif';

/** Images, video, audio and PDFs — used for post / story media. */
export const ACCEPT_MEDIA =
  'image/*,video/*,audio/*,application/pdf,.jpg,.jpeg,.png,.webp,.gif,.heic,.heif,.mp4,.mov,.webm,.mp3,.wav,.m4a,.pdf';

/** Text-ish documents for AI / library ingestion. */
export const ACCEPT_DOCUMENTS =
  'application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown,text/csv,application/json,.pdf,.doc,.docx,.txt,.md,.csv,.json';

/** Documents + images, for chat attachments and verification uploads. */
export const ACCEPT_ATTACHMENTS = `image/*,${ACCEPT_DOCUMENTS}`;

/** Roster / whitelist imports — genuinely format-specific. */
export const ACCEPT_SPREADSHEETS =
  'text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.csv,.xlsx,.xls';

export type FileKind = 'image' | 'video' | 'audio' | 'document' | 'spreadsheet' | 'other';

const DOC_EXT = /\.(pdf|docx?|txt|md|rtf|odt)$/i;
const SHEET_EXT = /\.(csv|xlsx?|ods)$/i;

/** Best-effort kind detection that works even when the browser reports no MIME. */
export const detectKind = (file: File): FileKind => {
  const type = (file.type || '').toLowerCase();
  const name = file.name || '';
  if (type.startsWith('image/') || /\.(jpe?g|png|gif|webp|heic|heif|bmp|avif)$/i.test(name)) return 'image';
  if (type.startsWith('video/') || /\.(mp4|mov|webm|mkv|avi)$/i.test(name)) return 'video';
  if (type.startsWith('audio/') || /\.(mp3|wav|m4a|aac|ogg)$/i.test(name)) return 'audio';
  if (SHEET_EXT.test(name) || type.includes('spreadsheet') || type === 'text/csv') return 'spreadsheet';
  if (DOC_EXT.test(name) || type === 'application/pdf' || type.startsWith('text/') || type.includes('word'))
    return 'document';
  return 'other';
};

export interface ValidateOptions {
  /** Maximum size per file, in megabytes. */
  maxSizeMB?: number;
  /** Allowed kinds. Omit to allow everything. */
  kinds?: FileKind[];
  /** Maximum number of files accepted in one selection. */
  maxFiles?: number;
}

export interface ValidationResult {
  valid: File[];
  errors: string[];
}

/**
 * Validates a user selection AFTER the picker closes. The `accept` attribute is
 * only a hint and is trivially bypassed, so this (plus the server-side checks in
 * the edge functions and the storage bucket limits) is the real gate.
 */
export const validateFiles = (
  files: FileList | File[] | null | undefined,
  { maxSizeMB, kinds, maxFiles }: ValidateOptions = {},
): ValidationResult => {
  const list = Array.from(files ?? []);
  const errors: string[] = [];
  const valid: File[] = [];

  const capped = typeof maxFiles === 'number' ? list.slice(0, maxFiles) : list;
  if (typeof maxFiles === 'number' && list.length > maxFiles) {
    errors.push(`Only the first ${maxFiles} file${maxFiles === 1 ? '' : 's'} will be used.`);
  }

  for (const file of capped) {
    if (typeof maxSizeMB === 'number' && file.size > maxSizeMB * 1024 * 1024) {
      errors.push(`"${file.name}" is too large (max ${maxSizeMB}MB).`);
      continue;
    }
    if (kinds && kinds.length && !kinds.includes(detectKind(file))) {
      errors.push(`"${file.name}" is not a supported file type.`);
      continue;
    }
    valid.push(file);
  }

  return { valid, errors };
};
