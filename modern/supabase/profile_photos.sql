-- Private, account-scoped profile photos; no client DELETE privilege.
create table if not exists public.profile_photos (
 user_id uuid primary key references auth.users(id) on delete cascade,
 photo text not null check (length(photo) <= 160000 and photo ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$'),
 updated_at timestamptz not null default now()
);
alter table public.profile_photos enable row level security;
revoke all on public.profile_photos from public, anon, authenticated;
grant select, insert, update on public.profile_photos to authenticated;
create policy "Read own profile photo" on public.profile_photos for select to authenticated using ((select auth.uid()) = user_id);
create policy "Insert own profile photo" on public.profile_photos for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Replace own profile photo" on public.profile_photos for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
