-- Run this once in Supabase: Dashboard > SQL Editor > New query > paste > Run.

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique not null,
  created_at timestamptz default now()
);

create table subreddits (
  name text primary key check (name ~ '^[A-Za-z0-9_]{3,21}$'),
  title text default '',
  description text default '',
  created_by uuid default auth.uid() references profiles,
  created_at timestamptz default now()
);

create table posts (
  id bigint generated always as identity primary key,
  sub text not null references subreddits(name) on delete cascade,
  author_id uuid not null default auth.uid() references profiles,
  author text,
  title text not null check (char_length(title) between 1 and 300),
  url text default '',
  body text default '',
  score int default 0,
  comments int default 0,
  created_at timestamptz default now()
);

create table comments (
  id bigint generated always as identity primary key,
  post_id bigint not null references posts on delete cascade,
  parent_id bigint references comments on delete cascade,
  author_id uuid not null default auth.uid() references profiles,
  author text,
  body text not null check (char_length(body) between 1 and 10000),
  score int default 0,
  created_at timestamptz default now()
);

create table votes (
  user_id uuid not null default auth.uid() references profiles on delete cascade,
  kind text not null check (kind in ('post','comment')),
  target_id bigint not null,
  value smallint not null check (value in (-1, 1)),
  primary key (user_id, kind, target_id)
);

-- New sign-up -> profile row with the chosen username
create function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, username) values (new.id, coalesce(new.raw_user_meta_data->>'username', 'user_' || substr(new.id::text, 1, 8)));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- Stamp the real username on posts/comments (can't be faked) and lock score fields
create function stamp_author() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.author_id := auth.uid();
  new.author := (select username from profiles where id = auth.uid());
  new.score := 0;
  if tg_table_name = 'posts' then new.comments := 0; end if;
  return new;
end $$;
create trigger posts_stamp before insert on posts for each row execute function stamp_author();
create trigger comments_stamp before insert on comments for each row execute function stamp_author();

-- Keep scores in sync with votes
create function apply_vote() returns trigger language plpgsql security definer set search_path = public as $$
declare delta int; k text; t bigint;
begin
  delta := coalesce(case when tg_op <> 'DELETE' then new.value end, 0) - coalesce(case when tg_op <> 'INSERT' then old.value end, 0);
  k := coalesce(new.kind, old.kind); t := coalesce(new.target_id, old.target_id);
  if k = 'post' then update posts set score = score + delta where id = t;
  else update comments set score = score + delta where id = t; end if;
  return null;
end $$;
create trigger votes_apply after insert or update or delete on votes for each row execute function apply_vote();

-- Keep comment counts in sync
create function count_comments() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then update posts set comments = comments + 1 where id = new.post_id;
  else update posts set comments = greatest(comments - 1, 0) where id = old.post_id; end if;
  return null;
end $$;
create trigger comments_count after insert or delete on comments for each row execute function count_comments();

-- Security: everyone can read; you can only write as yourself
alter table profiles enable row level security;
alter table subreddits enable row level security;
alter table posts enable row level security;
alter table comments enable row level security;
alter table votes enable row level security;

create policy "read" on profiles for select using (true);
create policy "read" on subreddits for select using (true);
create policy "create" on subreddits for insert to authenticated with check (created_by = auth.uid());
create policy "read" on posts for select using (true);
create policy "create" on posts for insert to authenticated with check (true);
create policy "delete own" on posts for delete using (author_id = auth.uid());
create policy "read" on comments for select using (true);
create policy "create" on comments for insert to authenticated with check (true);
create policy "edit own" on comments for update using (author_id = auth.uid());
create policy "read" on votes for select using (true);
create policy "vote" on votes for insert to authenticated with check (user_id = auth.uid());
create policy "change vote" on votes for update using (user_id = auth.uid());
create policy "unvote" on votes for delete using (user_id = auth.uid());

-- Only let users change a comment's body (for "delete"), nothing else
revoke update on comments from authenticated, anon;
grant update (body) on comments to authenticated;

-- Starter communities
insert into subreddits (name, title, description, created_by) values
  ('askanything', 'Ask Anything', 'Ask a question, get answers from strangers.', null),
  ('pics', 'Pics', 'Pictures and images.', null),
  ('science', 'Science', 'News and discussion about science.', null),
  ('programming', 'Programming', 'Computer programming links and talk.', null),
  ('todayilearned', 'Today I Learned', 'Interesting facts you just found out.', null),
  ('nyc', 'New York City', 'All things NYC.', null);

-- Table access for the website (newer Supabase projects need this)
grant usage on schema public to anon, authenticated;
grant select on all tables in schema public to anon, authenticated;
grant insert on subreddits, posts, comments, votes to authenticated;
grant delete on posts, votes to authenticated;
grant update on votes to authenticated;
grant update (body) on comments to authenticated;
grant usage on all sequences in schema public to authenticated;
