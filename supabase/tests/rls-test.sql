-- Row level security tests for Korkai. Run with supabase/tests/run-rls-tests.sh.
-- Two learners (A and B) and one admin (C). Every check raises an error if a rule leaks.
\set ON_ERROR_STOP on
insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', '{"user_name":"alice"}'),
  ('00000000-0000-0000-0000-00000000000b', '{"user_name":"bobby"}'),
  ('00000000-0000-0000-0000-00000000000c', '{"user_name":"carol"}');
update public.profiles set is_admin = true where id = '00000000-0000-0000-0000-00000000000c';
update public.profiles set is_public = false where id = '00000000-0000-0000-0000-00000000000b';

create or replace function pg_temp.as_user(uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid, false);
  perform set_config('request.jwt.claim.role', case when uid = '' then 'anon' else 'authenticated' end, false);
end $$;
create or replace function pg_temp.expect(ok boolean, what text) returns void language plpgsql as $$
begin
  if not ok then raise exception 'RLS TEST FAILED: %', what; end if;
  raise notice 'ok: %', what;
end $$;

-- A writes own progress
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
set role authenticated;
insert into public.progress (user_id, item_key) values ('00000000-0000-0000-0000-00000000000a', 'a:dbms/indexes');
select pg_temp.expect((select count(*) from public.progress where user_id = '00000000-0000-0000-0000-00000000000a') = 1, 'learner can write and read own progress');
reset role;

-- B (private profile) writes progress; A must not see or change it
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
set role authenticated;
insert into public.progress (user_id, item_key) values ('00000000-0000-0000-0000-00000000000b', 'a:os/deadlocks');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
set role authenticated;
select pg_temp.expect((select count(*) from public.progress where user_id = '00000000-0000-0000-0000-00000000000b') = 0, 'cannot read another learner''s private progress');
update public.progress set score = 99 where user_id = '00000000-0000-0000-0000-00000000000b';
delete from public.progress where user_id = '00000000-0000-0000-0000-00000000000b';
do $$ begin
  begin
    insert into public.progress (user_id, item_key) values ('00000000-0000-0000-0000-00000000000b', 'a:forged');
    raise exception 'RLS TEST FAILED: inserted progress for another learner';
  exception when insufficient_privilege then raise notice 'ok: cannot write progress for another learner';
  end;
end $$;
select pg_temp.expect((select count(*) from public.profiles where id <> '00000000-0000-0000-0000-00000000000a') = 0, 'cannot read other profiles rows (goals, interview date)');
update public.profiles set points = 1 where id = '00000000-0000-0000-0000-00000000000b';
update public.profiles set is_admin = true where id = '00000000-0000-0000-0000-00000000000a';
reset role;
select pg_temp.expect((select score from public.progress where user_id = '00000000-0000-0000-0000-00000000000b') is null
  and (select count(*) from public.progress where user_id = '00000000-0000-0000-0000-00000000000b') = 1, 'another learner''s progress unchanged');
-- B's points are what the database counted from B's own progress (one article), not the 1 A tried to set.
select pg_temp.expect((select points from public.profiles where id = '00000000-0000-0000-0000-00000000000b') = 10, 'cannot change another learner''s profile');
select pg_temp.expect(not (select is_admin from public.profiles where id = '00000000-0000-0000-0000-00000000000a'), 'cannot make yourself admin');

-- Public data: anyone (signed out) sees public profiles and leaderboard, not private ones, not base tables
update public.profiles set points = 50 where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
select pg_temp.as_user('');
set role anon;
select pg_temp.expect((select count(*) from public.leaderboard) = 1, 'leaderboard shows public profiles only');
select pg_temp.expect((select count(*) from public.public_profiles where handle like 'bobby%') = 0, 'private profile hidden from public view');
do $$ begin
  if (select count(*) from public.profiles) > 0 then raise exception 'FAIL: signed-out visitors can read the profiles table'; end if;
  raise notice 'ok: signed-out visitors cannot read the profiles table';
exception when insufficient_privilege then raise notice 'ok: signed-out visitors cannot read the profiles table';
end $$;
reset role;

-- Comments: anyone reads, only the author edits or deletes, signed-out cannot post
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
set role authenticated;
insert into public.comments (target, body, user_id) values ('article:dbms/indexes', 'Great article', '00000000-0000-0000-0000-00000000000a');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
set role authenticated;
update public.comments set body = 'hacked';
delete from public.comments;
do $$ begin
  begin
    insert into public.comments (target, body, user_id) values ('article:dbms/indexes', 'as alice', '00000000-0000-0000-0000-00000000000a');
    raise exception 'RLS TEST FAILED: posted a comment as someone else';
  exception when insufficient_privilege then raise notice 'ok: cannot post as someone else';
  end;
end $$;
reset role;
select pg_temp.expect((select body from public.comments) = 'Great article', 'another learner cannot edit or delete a comment');
select pg_temp.as_user('');
set role anon;
select pg_temp.expect((select count(*) from public.comments_public) = 1, 'signed-out visitors can read comments');
do $$ begin
  begin
    insert into public.comments (target, body, user_id) values ('article:x', 'anon', '00000000-0000-0000-0000-00000000000a');
    raise exception 'RLS TEST FAILED: signed-out visitor posted';
  exception when insufficient_privilege then raise notice 'ok: signed-out visitors cannot post';
  end;
end $$;
reset role;

-- Experiences: author only
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
set role authenticated;
insert into public.experiences (company, role, year, result, difficulty, body, user_id)
  values ('amazon', 'SDE-1', 2026, 'offer', 3, 'Two DSA rounds and a bar raiser round focused on leadership principles.', '00000000-0000-0000-0000-00000000000a');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
set role authenticated;
update public.experiences set body = 'changed by someone else';
reset role;
select pg_temp.expect((select body from public.experiences) like 'Two DSA%', 'another learner cannot edit an experience');

-- Reports: signed-in can report, only admins read all reports
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
set role authenticated;
insert into public.reports (target_type, target_id, reason, reporter)
  select 'comment', id, 'spam', '00000000-0000-0000-0000-00000000000b' from public.comments_public limit 1;
select pg_temp.expect((select count(*) from public.reports) = 1, 'a learner can report a post and see their own report');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
set role authenticated;
select pg_temp.expect((select count(*) from public.reports) = 0, 'a learner cannot read other people''s reports');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
set role authenticated;
select pg_temp.expect((select count(*) from public.reports) = 1, 'admin can read reports');
update public.comments set hidden = true;
reset role;
select pg_temp.expect((select hidden from public.comments), 'admin can hide a post');

-- Content items: only admins write; learners see published only
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
set role authenticated;
do $$ begin
  begin
    insert into public.content_items (module_id, slug, title, body, published) values ('dbms', 'x', 'X', 'body', true);
    raise exception 'RLS TEST FAILED: learner wrote admin content';
  exception when insufficient_privilege or check_violation or not_null_violation then raise notice 'ok: learners cannot write content';
  end;
end $$;
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
set role authenticated;
insert into public.content_items (module_id, slug, title, body, published) values ('dbms', 'draft-one', 'Draft', 'body', false);
reset role;
select pg_temp.as_user('');
set role anon;
select pg_temp.expect((select count(*) from public.content_items) = 0, 'unpublished content is hidden');
reset role;

-- Admin-only functions
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
set role authenticated;
do $$ begin
  begin
    perform public.admin_stats();
    raise exception 'RLS TEST FAILED: learner called admin_stats';
  exception when others then
    if sqlerrm like 'RLS TEST FAILED%' then raise; end if;
    raise notice 'ok: admin_stats is admin-only';
  end;
end $$;
reset role;

-- Push subscriptions are private
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
set role authenticated;
select public.save_push_subscription('https://push.example/a', '{"p256dh":"x","auth":"y"}');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
set role authenticated;
select pg_temp.expect((select count(*) from public.push_subscriptions) = 0, 'cannot read another learner''s push subscription');
reset role;

-- Account deletion: anon is refused; a learner deletes only themselves, and their rows go too
do $$ begin
  perform pg_temp.as_user('');
  set local role anon;
  begin
    perform public.delete_my_account();
    raise exception 'RLS TEST FAILED: anon could call delete_my_account';
  exception when insufficient_privilege then raise notice 'ok: anon cannot call delete_my_account';
  end;
end $$;
reset role;
insert into auth.users (id, raw_user_meta_data) values ('00000000-0000-0000-0000-00000000000d', '{"user_name":"dave"}');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
set role authenticated;
insert into public.progress (user_id, item_key) values ('00000000-0000-0000-0000-00000000000d', 'a:os/paging');
select public.delete_my_account();
reset role;
select pg_temp.expect(not exists (select 1 from auth.users where id = '00000000-0000-0000-0000-00000000000d'), 'learner can delete their own account');
select pg_temp.expect(not exists (select 1 from public.progress where user_id = '00000000-0000-0000-0000-00000000000d'), 'deleting an account removes its progress');
select pg_temp.expect(exists (select 1 from auth.users where id = '00000000-0000-0000-0000-00000000000a'), 'deleting one account leaves other accounts alone');

-- Points, streaks and solved problems are counted by the database, never sent by the browser.
-- E is a fresh public learner; A is the bystander whose numbers must not move.
insert into auth.users (id, raw_user_meta_data) values ('00000000-0000-0000-0000-00000000000e', '{"user_name":"erin"}');
select points as a_points_before, solved as a_solved_before from public.profiles where id = '00000000-0000-0000-0000-00000000000a' \gset
select item_key as easy_key, points as easy_pts from public.item_points where kind = 'problem' order by item_key limit 1 \gset
select item_key as quiz_key, points as quiz_pts, max_score as quiz_max from public.item_points where kind = 'quiz' order by item_key limit 1 \gset
select pg_temp.expect((select count(*) from public.item_points) > 500, 'the item list is loaded');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e');
set role authenticated;
update public.profiles set points = 5000, streak = 99, longest_streak = 99, solved = 99 where id = '00000000-0000-0000-0000-00000000000e';
select pg_temp.expect((select (points, streak, longest_streak, solved) = (0, 0, 0, 0) from public.profiles where id = '00000000-0000-0000-0000-00000000000e'),
  'a learner cannot set their own points, streak or solved count');
insert into public.progress (user_id, item_key) values ('00000000-0000-0000-0000-00000000000e', 'a:two-pointers');
select pg_temp.expect((select points from public.profiles where id = '00000000-0000-0000-0000-00000000000e') = 10, 'reading a real article adds 10 points');
insert into public.progress (user_id, item_key) values ('00000000-0000-0000-0000-00000000000e', :'easy_key');
select pg_temp.expect((select points = 10 + :easy_pts and solved = 1 from public.profiles where id = '00000000-0000-0000-0000-00000000000e'),
  'solving a real problem adds its points and counts as solved');
insert into public.progress (user_id, item_key, score, max_score) values
  ('00000000-0000-0000-0000-00000000000e', 'p:no-such-problem', null, null),
  ('00000000-0000-0000-0000-00000000000e', 'a:no-such-article', null, null),
  ('00000000-0000-0000-0000-00000000000e', 'q:no-such-quiz', 50, 50),
  ('00000000-0000-0000-0000-00000000000e', 'a:x/*', null, null);
select pg_temp.expect((select points = 10 + :easy_pts and solved = 1 from public.profiles where id = '00000000-0000-0000-0000-00000000000e'),
  'unknown keys (and the rule rows themselves) give 0 points');
insert into public.progress (user_id, item_key, score, max_score, done_at) values ('00000000-0000-0000-0000-00000000000e', :'quiz_key', 999, 999, now() + interval '30 days');
select pg_temp.expect((select score = :quiz_max and max_score = :quiz_max and done_at <= now() from public.progress
  where user_id = '00000000-0000-0000-0000-00000000000e' and item_key = :'quiz_key'), 'an inflated quiz score is stored as the real question count');
select pg_temp.expect((select points from public.profiles where id = '00000000-0000-0000-0000-00000000000e') = 10 + :easy_pts + :quiz_max * :quiz_pts,
  'an inflated quiz score earns at most full marks');
update public.progress set score = -40 where user_id = '00000000-0000-0000-0000-00000000000e' and item_key = :'quiz_key';
select pg_temp.expect((select points from public.profiles where id = '00000000-0000-0000-0000-00000000000e') = 10 + :easy_pts,
  'a negative quiz score counts as 0');
delete from public.progress where user_id = '00000000-0000-0000-0000-00000000000e' and item_key = 'a:two-pointers';
select pg_temp.expect((select points from public.profiles where id = '00000000-0000-0000-0000-00000000000e') = :easy_pts,
  'removing progress lowers the points');
reset role;
select pg_temp.expect((select points = :a_points_before and solved = :a_solved_before from public.profiles where id = '00000000-0000-0000-0000-00000000000a'),
  'another learner''s points are unaffected');

-- Articles and quizzes an admin published count; drafts do not.
insert into public.content_items (module_id, slug, title, body, published, quiz)
  values ('dbms', 'extra-one', 'Extra', 'body', true, '[{"q":"a"},{"q":"b"}]');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e');
set role authenticated;
insert into public.progress (user_id, item_key, score, max_score) values
  ('00000000-0000-0000-0000-00000000000e', 'a:x/dbms/extra-one', null, null),
  ('00000000-0000-0000-0000-00000000000e', 'q:x/dbms/extra-one', 9, 9),
  ('00000000-0000-0000-0000-00000000000e', 'a:x/dbms/draft-one', null, null);
select pg_temp.expect((select points from public.profiles where id = '00000000-0000-0000-0000-00000000000e') = :easy_pts + 10 + 2 * 4,
  'a published extra article and quiz count (quiz capped at its 2 questions); a draft does not');
reset role;

-- Streaks come from activity, and only recent days can be recorded.
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e');
set role authenticated;
insert into public.activity (user_id, day, count) values
  ('00000000-0000-0000-0000-00000000000e', (now() at time zone 'UTC')::date, 2),
  ('00000000-0000-0000-0000-00000000000e', (now() at time zone 'UTC')::date - 1, 1);
insert into public.activity (user_id, day, count) values
  ('00000000-0000-0000-0000-00000000000e', (now() at time zone 'UTC')::date - 2, 1),
  ('00000000-0000-0000-0000-00000000000e', (now() at time zone 'UTC')::date - 30, 1),
  ('00000000-0000-0000-0000-00000000000e', (now() at time zone 'UTC')::date + 5, 1)
  on conflict (user_id, day) do update set count = excluded.count;
select pg_temp.expect((select count(*) from public.activity where user_id = '00000000-0000-0000-0000-00000000000e') = 2,
  'activity for old or future days is skipped (no backfilled streaks)');
select pg_temp.expect((select streak = 2 and longest_streak = 2 from public.profiles where id = '00000000-0000-0000-0000-00000000000e'),
  'the streak is counted from activity');
update public.profiles set streak = 40 where id = '00000000-0000-0000-0000-00000000000e';
update public.activity set day = day - 10 where user_id = '00000000-0000-0000-0000-00000000000e';
select pg_temp.expect((select count(*) from public.activity where user_id = '00000000-0000-0000-0000-00000000000e'
  and day >= (now() at time zone 'UTC')::date - 1) = 2 and (select streak from public.profiles where id = '00000000-0000-0000-0000-00000000000e') = 2,
  'activity cannot be moved to other days, and the streak cannot be set directly');
select pg_temp.expect(((public.my_rank())->>'points')::int = :easy_pts + 18 and ((public.my_rank())->>'streak')::int = 2, 'my_rank returns your counted points and streak');
do $$ begin
  begin
    perform public.recompute_all_stats();
    raise exception 'RLS TEST FAILED: a learner could call recompute_all_stats';
  exception when insufficient_privilege then raise notice 'ok: learners cannot call recompute_all_stats';
  end;
  begin
    perform public.recompute_user_stats('00000000-0000-0000-0000-00000000000a');
    raise exception 'RLS TEST FAILED: a learner could call recompute_user_stats';
  exception when insufficient_privilege then raise notice 'ok: learners cannot call recompute_user_stats';
  end;
  begin
    insert into public.item_points (item_key, kind, points) values ('p:my-own-item', 'problem', 100000);
    raise exception 'RLS TEST FAILED: a learner could add to the item list';
  exception when insufficient_privilege then raise notice 'ok: learners cannot change the item list';
  end;
end $$;
reset role;

-- Older history (written before these rules) still counts for the longest streak; a streak
-- that was missed shows as 0 publicly even before the learner comes back.
insert into public.activity (user_id, day, count)
  select '00000000-0000-0000-0000-00000000000e', (now() at time zone 'UTC')::date - d, 1 from generate_series(20, 24) d;
select pg_temp.expect((select streak = 2 and longest_streak = 5 from public.profiles where id = '00000000-0000-0000-0000-00000000000e'),
  'the longest streak is the longest run of active days');
delete from public.activity where user_id = '00000000-0000-0000-0000-00000000000e' and day >= (now() at time zone 'UTC')::date - 1;
select pg_temp.expect((select streak = 0 and longest_streak = 5 from public.profiles where id = '00000000-0000-0000-0000-00000000000e'),
  'removing activity lowers the streak');
update public.profiles set streak = 7 where id = '00000000-0000-0000-0000-00000000000e';
select pg_temp.as_user('');
set role anon;
select pg_temp.expect((select streak from public.public_profiles where id = '00000000-0000-0000-0000-00000000000e') = 0,
  'a streak with a missed day shows as 0 on the public profile');
select pg_temp.expect((select count(*) from public.item_points) > 500, 'visitors can read the item list');
reset role;

-- Every table in public has row level security on
select pg_temp.expect(not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity), 'row level security is on for every table');
\echo ALL RLS TESTS PASSED
