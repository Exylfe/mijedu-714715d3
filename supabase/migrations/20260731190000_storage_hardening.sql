-- Storage hardening: per-bucket MIME/size validation + owner-scoped post-media writes.
--
-- 1. Validation trigger on storage.objects. The mimetype/size metadata is
--    client-declared, so this is defense-in-depth: it blocks gross abuse
--    (oversized files, non-media served from image buckets, uploads to unknown
--    buckets) but is not a magic-byte scanner. Keep the allowlists in sync with
--    what the frontend actually uploads (see src/components/** and src/pages/**).

create or replace function public.validate_storage_upload()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  _mime   text   := lower(coalesce(new.metadata->>'mimetype', ''));
  _size   bigint := coalesce((new.metadata->>'size')::bigint, 0);
  _bucket text   := new.bucket_id;
  _allowed text[];
  _max_mb int;
begin
  case _bucket
    when 'avatars' then
      _allowed := array['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif'];
      _max_mb := 5;
    when 'banners' then
      _allowed := array['image/jpeg','image/png','image/webp','image/gif'];
      _max_mb := 5;
    when 'post-media' then
      _allowed := array['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif','video/mp4','video/webm','video/quicktime','video/x-m4v','application/octet-stream'];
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

  if _size <= 0 then
    raise exception 'file size metadata missing or invalid';
  end if;
  if _size > (_max_mb * 1024 * 1024) then
    raise exception 'file exceeds % MB limit for bucket "%"', _max_mb, _bucket;
  end if;
  if not (_mime = any(_allowed)) then
    raise exception 'file type "%" is not allowed in bucket "%"', _mime, _bucket;
  end if;

  return new;
end;
$$;

drop trigger if exists validate_storage_upload on storage.objects;
create trigger validate_storage_upload
  before insert or update
  on storage.objects
  for each row
  execute function public.validate_storage_upload();

-- 2. post-media writes must live in the uploader's own folder, matching the
--    existing delete policy and the uid/<category>/<file> path convention used by
--    every uploader (MediaUploader, CreatePostModal, StoryCreatorModal,
--    ChatInterface, BrandProducts, ProductForm).
drop policy if exists "Auth upload post-media" on storage.objects;
create policy "Auth upload own post-media"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'post-media'
  and auth.uid()::text = (storage.foldername(name))[1]
);
