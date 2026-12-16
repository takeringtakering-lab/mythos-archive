
begin;

-- Supplemental media metadata only. Existing archive JSON files are untouched.
create table if not exists public.archive_media (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  category text not null default 'その他',
  related_type text,
  related_id text,
  file_path text not null unique,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 26214400),
  created_at timestamptz not null default now()
);
alter table public.archive_media enable row level security;
grant select on public.archive_media to anon, authenticated;
drop policy if exists "Public can view archive media metadata" on public.archive_media;
create policy "Public can view archive media metadata"
on public.archive_media for select to anon, authenticated using (true);

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('archive-media','archive-media',true,26214400,
  array['image/jpeg','image/png','image/webp','image/gif','image/avif','application/pdf'])
on conflict (id) do update set
  public=true,
  file_size_limit=26214400,
  allowed_mime_types=excluded.allowed_mime_types;

commit;
