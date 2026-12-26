-- XiniXapas community: independent from the collection administrator and curated favorites.
begin;
create schema if not exists xini_private;
revoke all on schema xini_private from public, anon, authenticated;

create table public.xinixapas_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 60),
  avatar_key text not null default 'forest' check (avatar_key in ('forest','amber','ocean','rose','violet','slate','sun','mint')),
  avatar_data text check (avatar_data is null or (char_length(avatar_data) <= 120000 and avatar_data ~ '^data:image/(webp|jpeg);base64,[A-Za-z0-9+/=]+$'))
);
alter table public.xinixapas_profiles enable row level security;
revoke all on public.xinixapas_profiles from public, anon, authenticated;
grant select,insert,update on public.xinixapas_profiles to authenticated;
create policy "profile belongs to signed-in owner" on public.xinixapas_profiles for select to authenticated using ((select auth.uid())=user_id and coalesce((select (auth.jwt()->>'is_anonymous')::boolean),false)=false);
create policy "create own profile" on public.xinixapas_profiles for insert to authenticated with check ((select auth.uid())=user_id and coalesce((select (auth.jwt()->>'is_anonymous')::boolean),false)=false);
create policy "edit own profile" on public.xinixapas_profiles for update to authenticated using ((select auth.uid())=user_id and coalesce((select (auth.jwt()->>'is_anonymous')::boolean),false)=false) with check ((select auth.uid())=user_id and coalesce((select (auth.jwt()->>'is_anonymous')::boolean),false)=false);

create table public.xinixapas_likes (
  user_id uuid not null references auth.users(id) on delete cascade,
  cap_id text not null check (char_length(cap_id) between 1 and 80),
  primary key(user_id,cap_id)
);
alter table public.xinixapas_likes enable row level security;
revoke all on public.xinixapas_likes from public, anon, authenticated;
grant select,insert,delete on public.xinixapas_likes to authenticated;
create policy "see own likes" on public.xinixapas_likes for select to authenticated using ((select auth.uid())=user_id and coalesce((select (auth.jwt()->>'is_anonymous')::boolean),false)=false);
create policy "like an existing cap only as oneself" on public.xinixapas_likes for insert to authenticated with check (
  (select auth.uid())=user_id and coalesce((select (auth.jwt()->>'is_anonymous')::boolean),false)=false
  and exists(select 1 from public.xinixapas_public_catalog c cross join lateral jsonb_array_elements(c.catalog) as item where c.id=1 and item->>'id'=cap_id)
);
create policy "remove own likes" on public.xinixapas_likes for delete to authenticated using ((select auth.uid())=user_id and coalesce((select (auth.jwt()->>'is_anonymous')::boolean),false)=false);

create table public.xinixapas_like_counts (
  cap_id text primary key,
  total integer not null check(total>=0)
);
alter table public.xinixapas_like_counts enable row level security;
revoke all on public.xinixapas_like_counts from public, anon, authenticated;
grant select on public.xinixapas_like_counts to anon, authenticated;
create policy "public aggregate only" on public.xinixapas_like_counts for select to anon,authenticated using (true);

-- Trigger only, not callable through the Data API. Updates are atomic under concurrent likes.
create function xini_private.adjust_like_count() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if TG_OP='INSERT' then
    insert into public.xinixapas_like_counts(cap_id,total) values (new.cap_id,1)
    on conflict (cap_id) do update set total=public.xinixapas_like_counts.total+1;
    return new;
  elsif TG_OP='DELETE' then
    update public.xinixapas_like_counts set total=greatest(total-1,0) where cap_id=old.cap_id;
    return old;
  end if;
  return null;
end;
$$;
revoke all on function xini_private.adjust_like_count() from public,anon,authenticated;
create trigger xini_adjust_like_count after insert or delete on public.xinixapas_likes
for each row execute function xini_private.adjust_like_count();
commit;
