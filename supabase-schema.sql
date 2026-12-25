-- Run once in a new Supabase project. Each authenticated user can only access their own catalog.
create table if not exists public.xinixapas_catalogs (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 catalog jsonb not null check (jsonb_typeof(catalog) = 'array'),
 revision integer not null default 1 check (revision > 0),
 updated_at timestamptz not null default now()
);
alter table public.xinixapas_catalogs enable row level security;
revoke all on public.xinixapas_catalogs from anon;
grant select,insert,update on public.xinixapas_catalogs to authenticated;
create policy "owner can read" on public.xinixapas_catalogs for select to authenticated using ((select auth.uid())=owner_id);
create policy "owner can create" on public.xinixapas_catalogs for insert to authenticated with check ((select auth.uid())=owner_id);
create policy "owner can update" on public.xinixapas_catalogs for update to authenticated using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
