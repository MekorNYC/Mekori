-- Lets the website read everything and lets logged-in users post, comment and vote.
-- (Row-level security rules in schema.sql still decide WHICH rows they can change.)
grant usage on schema public to anon, authenticated;
grant select on all tables in schema public to anon, authenticated;
grant insert on subreddits, posts, comments, votes to authenticated;
grant delete on posts, votes to authenticated;
grant update on votes to authenticated;
grant update (body) on comments to authenticated;
grant usage on all sequences in schema public to authenticated;
