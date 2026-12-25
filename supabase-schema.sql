-- Single shared catalog: public browsing, one explicitly authorized administrator.
-- First create the administrator in Supabase Auth; then insert the verified UUID in xinixapas_admin.
create table public.xinixapas_admin (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.xinixapas_admin enable row level security;
revoke all on table public.xinixapas_admin from public, anon, authenticated;
grant select on table public.xinixapas_admin to authenticated;
create policy "admin may verify own membership" on public.xinixapas_admin
  for select to authenticated using ((select auth.uid()) = user_id);

create table public.xinixapas_public_catalog (
  id integer primary key check (id=1),
  catalog jsonb not null check (jsonb_typeof(catalog)='array'),
  revision bigint not null default 1 check (revision>0)
);
alter table public.xinixapas_public_catalog enable row level security;
revoke all on table public.xinixapas_public_catalog from public, anon, authenticated;
grant select on table public.xinixapas_public_catalog to anon, authenticated;
grant update (catalog, revision) on table public.xinixapas_public_catalog to authenticated;
create policy "everyone can browse" on public.xinixapas_public_catalog
  for select to anon, authenticated using (true);
create policy "authorized admin can edit" on public.xinixapas_public_catalog
  for update to authenticated
  using (exists(select 1 from public.xinixapas_admin a where a.user_id=(select auth.uid())))
  with check (exists(select 1 from public.xinixapas_admin a where a.user_id=(select auth.uid())) and id=1);

-- Public photos: access is read-only except uploads from the administrator.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('xinixapas-photos','xinixapas-photos',true,5242880,array['image/webp','image/jpeg','image/png']);
create policy "unique admin can upload collection photos" on storage.objects
  for insert to authenticated with check (
    bucket_id='xinixapas-photos' and exists(
      select 1 from public.xinixapas_admin a where a.user_id=(select auth.uid())
    )
  );
