-- Guest voters: anonymous authenticated identities may vote only as themselves.
-- Existing profile/admin policies intentionally remain unchanged.
begin;
create policy "anonymous visitor reads own likes" on public.xinixapas_likes for select to authenticated using ((select auth.uid())=user_id and coalesce((select (auth.jwt()->>'is_anonymous')::boolean),false));
create policy "anonymous visitor likes existing cap" on public.xinixapas_likes for insert to authenticated with check ((select auth.uid())=user_id and coalesce((select (auth.jwt()->>'is_anonymous')::boolean),false) and exists(select 1 from public.xinixapas_public_catalog c cross join lateral jsonb_array_elements(c.catalog) item where c.id=1 and item->>'id'=cap_id));
create policy "anonymous visitor removes own likes" on public.xinixapas_likes for delete to authenticated using ((select auth.uid())=user_id and coalesce((select (auth.jwt()->>'is_anonymous')::boolean),false));
commit;
