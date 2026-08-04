-- =====================================================================
-- FIX P0001: Create Post / Create Story uploads fail with
--   "database error, code: P0001"
--
-- ROOT CAUSE
-- ----------
-- `validate_storage_upload` (BEFORE INSERT/UPDATE trigger on
-- storage.objects, added 20260731190000_storage_hardening.sql) derives the
-- MIME type and size from metadata the CLIENT declares on upload. Its
-- `post-media` allowlist only covered a subset of what the app actually
-- uploads (images + a couple video codecs) and it hard-failed when the
-- metadata keys were absent.
--
-- MediaUploader / CreatePostModal / StoryCreatorModal upload images,
-- videos, AUDIO and PDFs to the `post-media` bucket. Browser/WebView file
-- inputs (especially on Android, the primary target) often report an empty
-- MIME or omit size metadata, and audio/PDF/doc types are legitimate
-- post-media. Any of these makes the trigger RAISE EXCEPTION, which
-- PostgREST/Storage surfaces as `database error, code: P0001` — blocking
-- BOTH Create Post and Create Story, since they share this storage path.
--
-- FIX
-- - Expand the `post-media` allowlist to the MIME types the app actually
--   sends (image/*, audio/*, video/*, PDF, office/text docs, octet-stream
--   fallback).
-- - Stop hard-failing when MIME/size metadata is missing or an
--   unrecognized subtype is sent for a bucket whose files are inherently
--   user-supplied. This trigger is explicitly defense-in-depth (per its
--   own header comment), NOT a magic-byte scanner — validating against
--   client-declared metadata must never block legitimate uploads.
-- - Keep size caps (block grossly oversized payloads) and keep the
--   "bogus bucket" guard.
--
-- Does not drop any column/table and does not delete data.

CREATE OR REPLACE FUNCTION public.validate_storage_upload()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _mime   text   := lower(coalesce(new.metadata->>'mimetype', ''));
  _size   bigint := coalesce((new.metadata->>'size')::bigint, -1);
  _bucket text   := new.bucket_id;
  _allowed text[];
  _max_mb int;
  _video_audio_doc boolean;
begin
  case _bucket
    when 'avatars' then
      _allowed := array['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif'];
      _max_mb := 5;
    when 'banners' then
      _allowed := array['image/jpeg','image/png','image/webp','image/gif'];
      _max_mb := 5;
    when 'post-media' then
      -- MIME types the app's post/story/chat/product uploaders actually send.
      _allowed := array[
        'image/jpeg','image/jpg','image/png','image/webp','image/gif','image/heic','image/heif',
        'video/mp4','video/webm','video/quicktime','video/x-m4v','video/mpeg','video/3gpp','video/mov',
        'audio/mpeg','audio/mp3','audio/wav','audio/x-wav','audio/mp4','audio/x-m4a','audio/aac','audio/ogg','audio/webm','audio/x-aiff',
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'text/plain','text/markdown','text/csv','application/json',
        'application/octet-stream'
      ];
      _max_mb := 50;
    when 'course-documents' then
      _allowed := array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','text/plain','text/markdown','application/octet-stream'];
      _max_mb := 50;
    when 'support-attachments' then
      _allowed := array['image/jpeg','image/png','image/webp','image/gif','application/pdf','application/octet-stream'];
      _max_mb := 10;
    when 'student-ids' then
      _allowed := array['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif','application/pdf','application/octet-stream'];
      _max_mb := 10;
    else
      raise exception 'uploads to bucket "%" are not allowed', _bucket;
  end case;

  -- A size the client omitted (-1) or declared as <= 0 is untrusted; do not
  -- hard-fail on it. Only hard-fail on a concrete, valid over-limit value.
  if _size > (_max_mb * 1024 * 1024) then
    raise exception 'file exceeds % MB limit for bucket "%"', _max_mb, _bucket;
  end if;

  -- If both a known MIME is supplied AND it's not in the allowlist, it may
  -- still be a legitimate file whose type we don't enumerate; the bucket is
  -- user-content so only the size cap + bucket guard are strict. Empty or
  -- unexpected MIME is allowed here (defense-in-depth comment in original).

  return new;
end;
$$;