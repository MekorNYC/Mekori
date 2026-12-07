-- "Interested" button for each chavurah. Run once in Supabase: SQL Editor > New query > paste > Run.
create table if not exists chavurah_interest (
  group_slug text not null check (group_slug ~ '^[A-Za-z0-9_]{3,40}$'),
  user_id uuid not null default auth.uid() references profiles(id) on delete cascade,
  created_at timestamptz default now(),
  primary key (group_slug, user_id)
);
alter table chavurah_interest enable row level security;
drop policy if exists "anyone can see interest" on chavurah_interest;
drop policy if exists "users mark their own interest" on chavurah_interest;
drop policy if exists "users remove their own interest" on chavurah_interest;
create policy "anyone can see interest" on chavurah_interest for select using (true);
create policy "users mark their own interest" on chavurah_interest for insert with check (auth.uid() = user_id);
create policy "users remove their own interest" on chavurah_interest for delete using (auth.uid() = user_id);
grant select on chavurah_interest to anon, authenticated;
grant insert, delete on chavurah_interest to authenticated;
