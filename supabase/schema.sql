-- Korkai database. Paste this whole file into Supabase > SQL Editor > New query, then Run.
-- It is safe to run again: it only creates what is missing.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  handle text unique check (handle ~ '^[a-z0-9_-]{3,24}$'),
  display_name text check (char_length(display_name) <= 60),
  roles text[] not null default '{}',
  companies text[] not null default '{}',
  extra_modules text[] not null default '{}',
  level text check (level in ('beginner', 'intermediate', 'advanced')),
  placement_score int,
  interview_date date,
  daily_hours numeric(4, 1) not null default 2 check (daily_hours between 0.25 and 16),
  onboarded boolean not null default false,
  is_public boolean not null default true,
  plan_start_day date,
  plan_start_minutes int,
  points int not null default 0 check (points >= 0),
  streak int not null default 0,
  longest_streak int not null default 0,
  solved int not null default 0,
  is_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Added later; kept here so the policies and views below can use them on a fresh project.
-- banned is protected like is_admin: only admins (through admin_set_banned) can change it.
alter table public.profiles add column if not exists banned boolean not null default false;

create table if not exists public.progress (
  user_id uuid not null references public.profiles (id) on delete cascade,
  item_key text not null check (char_length(item_key) <= 120),
  done_at timestamptz not null default now(),
  score int,
  max_score int,
  primary key (user_id, item_key)
);

create table if not exists public.activity (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  count int not null default 0 check (count >= 0),
  primary key (user_id, day)
);

alter table public.profiles enable row level security;
alter table public.progress enable row level security;
alter table public.activity enable row level security;

-- Profiles: only you can read your full row (it holds your interview date and goals).
-- Others see just the public columns, through the public_profiles view further down.
-- is_admin can only be set from the Supabase dashboard (see the trigger below).
drop policy if exists "profiles readable" on public.profiles;
drop policy if exists "profiles read own" on public.profiles;
create policy "profiles read own" on public.profiles for select using (auth.uid() = id);
drop policy if exists "profiles insert own" on public.profiles;
create policy "profiles insert own" on public.profiles for insert with check (auth.uid() = id);
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

-- True when a user's profile is public. Runs with the table owner's rights so the
-- policies below can check it without opening the profiles table to everyone.
create or replace function public.is_public_profile(uid uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = uid and is_public);
$$;

-- Progress and activity: yours to write; readable by others only when your profile is public.
drop policy if exists "progress readable" on public.progress;
create policy "progress readable" on public.progress for select using (
  auth.uid() = user_id or public.is_public_profile(user_id));
drop policy if exists "progress write own" on public.progress;
create policy "progress write own" on public.progress for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "activity readable" on public.activity;
create policy "activity readable" on public.activity for select using (
  auth.uid() = user_id or public.is_public_profile(user_id));
drop policy if exists "activity write own" on public.activity;
create policy "activity write own" on public.activity for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Users cannot make themselves admins, or unban themselves.
create or replace function public.protect_admin_flag() returns trigger language plpgsql as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' and current_user not in ('postgres', 'supabase_admin') then
    if tg_op = 'INSERT' then
      new.is_admin := false;
      new.banned := false;
    else
      new.is_admin := old.is_admin;
      new.banned := old.banned;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists protect_admin_flag on public.profiles;
create trigger protect_admin_flag before insert or update on public.profiles
  for each row execute function public.protect_admin_flag();

-- A profile row appears as soon as someone signs up.
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare
  -- GitHub user name when there is one; never anything from the email address, since handles are public.
  base text := regexp_replace(lower(coalesce(new.raw_user_meta_data->>'user_name', 'learner')), '[^a-z0-9_]', '', 'g');
begin
  if char_length(base) < 3 then base := 'learner'; end if;
  insert into public.profiles (id, handle, display_name)
  values (new.id, left(base, 18) || floor(1000 + random() * 9000)::int,
          coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- What anyone can see about a public profile.
create or replace view public.public_profiles as
  select id, handle, display_name, roles, level, points, streak, longest_streak, solved, created_at
  from public.profiles
  where is_public and handle is not null and not banned;
grant select on public.public_profiles to anon, authenticated;

-- One global ranking of public profiles.
drop view if exists public.leaderboard;
create view public.leaderboard as
  select handle, display_name, points, streak, solved
  from public.public_profiles
  where points > 0
  order by points desc, solved desc
  limit 100;
grant select on public.leaderboard to anon, authenticated;

-- Lets the settings page check whether a profile name is free, private profiles included.
create or replace function public.handle_taken(h text, me uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where handle = h and id <> me);
$$;
grant execute on function public.handle_taken(text, uuid) to authenticated;


-- =====================================================================================
-- Community, admin and reminders. Everything below is also safe to run again.
-- =====================================================================================

-- ---------- reminder settings (columns on profiles) ----------
alter table public.profiles add column if not exists email_reminders boolean not null default false;
alter table public.profiles add column if not exists push_reminders boolean not null default false;
alter table public.profiles add column if not exists reminder_hour int not null default 19 check (reminder_hour between 0 and 23);
alter table public.profiles add column if not exists time_zone text not null default 'UTC' check (char_length(time_zone) <= 64);
alter table public.profiles add column if not exists weekly_summary boolean not null default false;
-- Bookkeeping for the reminders function, so nobody gets the same message twice in a day.
alter table public.profiles add column if not exists last_reminded_on date;
alter table public.profiles add column if not exists last_summary_on date;
alter table public.profiles add column if not exists summary_points_base int;
-- Secret token for the one-click unsubscribe link in reminder emails.
alter table public.profiles add column if not exists unsubscribe_token uuid not null default gen_random_uuid();

-- An unknown time zone name would break the hourly reminders, so fall back to UTC.
create or replace function public.check_time_zone() returns trigger language plpgsql as $$
begin
  begin
    perform now() at time zone new.time_zone;
  exception when others then
    new.time_zone := 'UTC';
  end;
  return new;
end $$;
drop trigger if exists check_time_zone on public.profiles;
create trigger check_time_zone before insert or update of time_zone on public.profiles
  for each row execute function public.check_time_zone();

-- ---------- helpers ----------
-- Both run with the table owner's rights so policies can ask without opening profiles to everyone.
create or replace function public.is_admin() returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;
create or replace function public.is_banned() returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce((select banned from public.profiles where id = auth.uid()), false);
$$;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.is_banned() to anon, authenticated;

-- True inside admin actions, the service role and functions owned by the database owner.
create or replace function public.trusted_writer() returns boolean
  language sql stable as $$
  select coalesce(auth.role(), '') = 'service_role'
      or current_user in ('postgres', 'supabase_admin')
      or public.is_admin();
$$;

-- ---------- comments ----------
-- target is what the comment is under, e.g. 'article:dbms/indexes' or 'problem:two-sum'.
create table if not exists public.comments (
  id bigint generated always as identity primary key,
  target text not null check (target ~ '^[a-z]+:[A-Za-z0-9/_.-]{1,160}$'),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) <= 4000 and char_length(btrim(body)) > 0),
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  hidden boolean not null default false
);
create index if not exists comments_target_idx on public.comments (target, id desc);
create index if not exists comments_user_idx on public.comments (user_id);
alter table public.comments enable row level security;

-- ---------- interview experiences ----------
create table if not exists public.experiences (
  id bigint generated always as identity primary key,
  company text not null check (company ~ '^[a-z0-9-]{1,40}$'),
  role text not null check (char_length(btrim(role)) between 1 and 80),
  year int not null check (year between 2000 and 2100),
  location text check (char_length(location) <= 80),
  result text not null default 'unknown' check (result in ('offer', 'reject', 'pending', 'unknown')),
  difficulty int check (difficulty between 1 and 5),
  rounds text check (char_length(rounds) <= 4000),
  body text not null check (char_length(body) <= 20000 and char_length(btrim(body)) >= 20),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  hidden boolean not null default false
);
create index if not exists experiences_company_idx on public.experiences (company, id desc);
create index if not exists experiences_user_idx on public.experiences (user_id);
alter table public.experiences enable row level security;

-- Authors may edit their words, but not un-hide a post, move it or change who wrote it.
create or replace function public.guard_post() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if not public.trusted_writer() then
      new.hidden := false;
      new.created_at := now();
      new.edited_at := null;
    end if;
    return new;
  end if;
  if not public.trusted_writer() then
    new.hidden := old.hidden;
    new.user_id := old.user_id;
    new.created_at := old.created_at;
    if tg_table_name = 'comments' then
      new.target := old.target;
    else
      new.company := old.company;
    end if;
  end if;
  if new.body is distinct from old.body then
    new.edited_at := now();
  end if;
  return new;
end $$;
drop trigger if exists guard_post on public.comments;
create trigger guard_post before insert or update on public.comments
  for each row execute function public.guard_post();
drop trigger if exists guard_post on public.experiences;
create trigger guard_post before insert or update on public.experiences
  for each row execute function public.guard_post();

drop policy if exists "comments read" on public.comments;
-- The table itself is readable only by the author and admins; everyone else reads comments_public below.
create policy "comments read" on public.comments for select
  using (auth.uid() = user_id or public.is_admin());
drop policy if exists "comments insert own" on public.comments;
create policy "comments insert own" on public.comments for insert to authenticated
  with check (auth.uid() = user_id and not public.is_banned());
drop policy if exists "comments update own" on public.comments;
create policy "comments update own" on public.comments for update to authenticated
  using (auth.uid() = user_id and not public.is_banned()) with check (auth.uid() = user_id);
drop policy if exists "comments admin update" on public.comments;
create policy "comments admin update" on public.comments for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists "comments delete own or admin" on public.comments;
create policy "comments delete own or admin" on public.comments for delete to authenticated
  using (auth.uid() = user_id or public.is_admin());

drop policy if exists "experiences read" on public.experiences;
-- The table itself is readable only by the author and admins; everyone else reads experiences_public below.
create policy "experiences read" on public.experiences for select
  using (auth.uid() = user_id or public.is_admin());
drop policy if exists "experiences insert own" on public.experiences;
create policy "experiences insert own" on public.experiences for insert to authenticated
  with check (auth.uid() = user_id and not public.is_banned());
drop policy if exists "experiences update own" on public.experiences;
create policy "experiences update own" on public.experiences for update to authenticated
  using (auth.uid() = user_id and not public.is_banned()) with check (auth.uid() = user_id);
drop policy if exists "experiences admin update" on public.experiences;
create policy "experiences admin update" on public.experiences for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists "experiences delete own or admin" on public.experiences;
create policy "experiences delete own or admin" on public.experiences for delete to authenticated
  using (auth.uid() = user_id or public.is_admin());

-- What everyone sees: visible posts with the author's public name. Authors with a private
-- profile show as "A Korkai learner". `mine` tells the app which posts the reader may edit.
-- These views run with the owner's rights (like public_profiles), and filter hidden posts themselves.
drop view if exists public.comments_public;
create view public.comments_public as
  select c.id, c.target, c.body, c.created_at, c.edited_at,
         pp.handle as author_handle,
         coalesce(pp.display_name, pp.handle, 'A Korkai learner') as author_name,
         coalesce(c.user_id = auth.uid(), false) as mine
  from public.comments c
  left join public.public_profiles pp on pp.id = c.user_id
  where not c.hidden;
grant select on public.comments_public to anon, authenticated;

drop view if exists public.experiences_public;
create view public.experiences_public as
  select e.id, e.company, e.role, e.year, e.location, e.result, e.difficulty, e.rounds, e.body, e.created_at, e.edited_at,
         pp.handle as author_handle,
         coalesce(pp.display_name, pp.handle, 'A Korkai learner') as author_name,
         coalesce(e.user_id = auth.uid(), false) as mine
  from public.experiences e
  left join public.public_profiles pp on pp.id = e.user_id
  where not e.hidden;
grant select on public.experiences_public to anon, authenticated;

-- ---------- reports ----------
create table if not exists public.reports (
  id bigint generated always as identity primary key,
  target_type text not null check (target_type in ('comment', 'experience')),
  target_id bigint not null,
  reporter uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  reason text not null check (reason in ('spam', 'abuse', 'harassment', 'off-topic', 'misinformation', 'personal-info', 'other')),
  details text check (char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open', 'dismissed', 'actioned')),
  created_at timestamptz not null default now(),
  unique (target_type, target_id, reporter)
);
create index if not exists reports_status_idx on public.reports (status, created_at desc);
alter table public.reports enable row level security;

drop policy if exists "reports read own or admin" on public.reports;
create policy "reports read own or admin" on public.reports for select to authenticated
  using (auth.uid() = reporter or public.is_admin());
drop policy if exists "reports insert own" on public.reports;
create policy "reports insert own" on public.reports for insert to authenticated
  with check (auth.uid() = reporter and status = 'open' and not public.is_banned());
drop policy if exists "reports admin update" on public.reports;
create policy "reports admin update" on public.reports for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists "reports admin delete" on public.reports;
create policy "reports admin delete" on public.reports for delete to authenticated
  using (public.is_admin());

-- A report must point at a post that exists. Once 3 different people have reported a post
-- (reports an admin dismissed do not count), it is hidden until an admin looks at it.
create or replace function public.handle_report() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  n int;
begin
  if new.target_type = 'comment' and not exists (select 1 from comments where id = new.target_id) then
    raise exception 'That comment no longer exists.';
  end if;
  if new.target_type = 'experience' and not exists (select 1 from experiences where id = new.target_id) then
    raise exception 'That post no longer exists.';
  end if;
  select count(distinct reporter) into n from reports
    where target_type = new.target_type and target_id = new.target_id and status <> 'dismissed';
  if n >= 3 then
    if new.target_type = 'comment' then
      update comments set hidden = true where id = new.target_id and not hidden;
    else
      update experiences set hidden = true where id = new.target_id and not hidden;
    end if;
  end if;
  return null;
end $$;
drop trigger if exists handle_report on public.reports;
create trigger handle_report after insert on public.reports
  for each row execute function public.handle_report();

-- Reports go away with the post they are about.
create or replace function public.drop_reports() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  delete from reports where target_type = tg_argv[0] and target_id = old.id;
  return null;
end $$;
drop trigger if exists drop_reports on public.comments;
create trigger drop_reports after delete on public.comments
  for each row execute function public.drop_reports('comment');
drop trigger if exists drop_reports on public.experiences;
create trigger drop_reports after delete on public.experiences
  for each row execute function public.drop_reports('experience');

-- ---------- admin-made content (articles and quiz sets) ----------
create table if not exists public.content_items (
  id uuid primary key default gen_random_uuid(),
  module_id text not null check (module_id ~ '^[a-z0-9-]{1,40}$'),
  slug text not null check (slug ~ '^[a-z0-9-]{1,80}$'),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  summary text not null default '' check (char_length(summary) <= 400),
  level text not null default 'beginner' check (level in ('beginner', 'intermediate', 'advanced')),
  body text not null default '' check (char_length(body) <= 200000),
  quiz jsonb not null default '[]'::jsonb check (jsonb_typeof(quiz) = 'array'),
  published boolean not null default false,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (module_id, slug)
);
alter table public.content_items enable row level security;

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists touch_updated_at on public.content_items;
create trigger touch_updated_at before update on public.content_items
  for each row execute function public.touch_updated_at();

drop policy if exists "content read published" on public.content_items;
create policy "content read published" on public.content_items for select
  using (published or public.is_admin());
drop policy if exists "content admin write" on public.content_items;
create policy "content admin write" on public.content_items for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- phone push subscriptions ----------
create table if not exists public.push_subscriptions (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  endpoint text not null unique check (char_length(endpoint) <= 1000 and endpoint like 'https://%'),
  keys jsonb not null check (keys ? 'p256dh' and keys ? 'auth'),
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
drop policy if exists "push own" on public.push_subscriptions;
create policy "push own" on public.push_subscriptions for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- One browser has one endpoint. If someone else signed in on this browser before, the
-- subscription moves to the person signing in now.
create or replace function public.save_push_subscription(p_endpoint text, p_keys jsonb) returns void
  language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  delete from push_subscriptions where endpoint = p_endpoint and user_id <> auth.uid();
  insert into push_subscriptions (user_id, endpoint, keys) values (auth.uid(), p_endpoint, p_keys)
    on conflict (endpoint) do update set keys = excluded.keys;
end $$;
revoke execute on function public.save_push_subscription(text, jsonb) from public, anon;
grant execute on function public.save_push_subscription(text, jsonb) to authenticated;

-- ---------- admin functions ----------
create or replace function public.admin_stats() returns json
  language plpgsql stable security definer set search_path = public as $$
declare
  result json;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  select json_build_object(
    'users', (select count(*) from profiles),
    'new_this_week', (select count(*) from profiles where created_at > now() - interval '7 days'),
    'active_today', (select count(distinct user_id) from activity where day >= current_date and count > 0),
    'active_week', (select count(distinct user_id) from activity where day > current_date - 7 and count > 0),
    'public_profiles', (select count(*) from profiles where is_public),
    'banned', (select count(*) from profiles where banned),
    'comments', (select count(*) from comments),
    'comments_week', (select count(*) from comments where created_at > now() - interval '7 days'),
    'experiences', (select count(*) from experiences),
    'hidden_posts', (select count(*) from comments where hidden) + (select count(*) from experiences where hidden),
    'open_reports', (select count(*) from reports where status = 'open'),
    'push_subscribers', (select count(distinct user_id) from push_subscriptions),
    'email_reminders', (select count(*) from profiles where email_reminders),
    'content_published', (select count(*) from content_items where published)
  ) into result;
  return result;
end $$;
revoke execute on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;

create or replace function public.admin_users(q text default '', lim int default 50)
  returns table (id uuid, handle text, display_name text, points int, streak int, solved int,
                 created_at timestamptz, last_active date, is_public boolean, is_admin boolean, banned boolean)
  language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return query
    select p.id, p.handle, p.display_name, p.points, p.streak, p.solved, p.created_at,
           (select max(a.day) from activity a where a.user_id = p.id and a.count > 0),
           p.is_public, p.is_admin, p.banned
    from profiles p
    where coalesce(q, '') = '' or p.handle ilike '%' || q || '%' or p.display_name ilike '%' || q || '%'
    order by p.created_at desc
    limit least(greatest(coalesce(lim, 50), 1), 200);
end $$;
revoke execute on function public.admin_users(text, int) from public, anon;
grant execute on function public.admin_users(text, int) to authenticated;

create or replace function public.admin_set_banned(uid uuid, flag boolean) returns void
  language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if uid = auth.uid() then raise exception 'You cannot ban yourself.'; end if;
  update profiles set banned = flag where id = uid;
end $$;
revoke execute on function public.admin_set_banned(uuid, boolean) from public, anon;
grant execute on function public.admin_set_banned(uuid, boolean) to authenticated;

-- Admins see who wrote a post (handles only, private profiles included).
create or replace function public.admin_handles(ids uuid[])
  returns table (id uuid, handle text, banned boolean)
  language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return query select p.id, p.handle, p.banned from profiles p where p.id = any(ids);
end $$;
revoke execute on function public.admin_handles(uuid[]) from public, anon;
grant execute on function public.admin_handles(uuid[]) to authenticated;

-- ---------- public profile helpers ----------
-- Tells a profile page whether a handle is private or does not exist, without showing anything else.
create or replace function public.profile_visibility(h text) returns text
  language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from public_profiles where handle = lower(h)) then 'public'
    when exists (select 1 from profiles where handle = lower(h)) then 'private'
    else 'missing' end;
$$;
grant execute on function public.profile_visibility(text) to anon, authenticated;

-- Your own place in the one global ranking (public profiles only).
create or replace function public.my_rank() returns json
  language plpgsql stable security definer set search_path = public as $$
declare
  me record;
  total int;
begin
  select count(*) into total from public_profiles where points > 0;
  select id, points, solved into me from public_profiles where id = auth.uid();
  if me.id is null then
    return json_build_object('rank', null, 'of', total);
  end if;
  return json_build_object('of', total, 'rank', (
    select count(*) + 1 from public_profiles pp
    where pp.points > me.points or (pp.points = me.points and pp.solved > me.solved)));
end $$;
grant execute on function public.my_rank() to authenticated;

-- ---------- reminders (used only by the reminders Edge Function, with the service role) ----------
create or replace function public.current_streak(uid uuid, upto date) returns int
  language plpgsql stable security definer set search_path = public as $$
declare
  n int := 0;
  d date := upto;
begin
  if not exists (select 1 from activity where user_id = uid and day = d and count > 0) then
    d := d - 1;
  end if;
  while exists (select 1 from activity where user_id = uid and day = d and count > 0) and n < 3660 loop
    n := n + 1;
    d := d - 1;
  end loop;
  return n;
end $$;
revoke execute on function public.current_streak(uuid, date) from public, anon, authenticated;

-- Everyone whose reminder hour is now, in their own time zone, with what the message needs.
create or replace function public.reminder_batch()
  returns table (user_id uuid, email text, name text, time_zone text, local_date date, is_sunday boolean,
                 done_today boolean, streak int, email_reminders boolean, push_reminders boolean,
                 weekly_summary boolean, last_reminded_on date, last_summary_on date, points int,
                 summary_points_base int, week_days_active int, week_articles int, week_problems int,
                 week_quizzes int, unsubscribe_token uuid)
  language sql stable security definer set search_path = public as $$
  with due as (
    select p.*, (now() at time zone p.time_zone)::date as ld
    from profiles p
    where not p.banned
      and (p.email_reminders or p.push_reminders or p.weekly_summary)
      and extract(hour from now() at time zone p.time_zone)::int = p.reminder_hour
  )
  select d.id, u.email::text, coalesce(d.display_name, d.handle, 'there'), d.time_zone, d.ld,
         extract(dow from d.ld)::int = 0,
         exists (select 1 from activity a where a.user_id = d.id and a.day = d.ld and a.count > 0),
         public.current_streak(d.id, d.ld),
         d.email_reminders, d.push_reminders, d.weekly_summary, d.last_reminded_on, d.last_summary_on,
         d.points, d.summary_points_base,
         (select count(*)::int from activity a where a.user_id = d.id and a.day > d.ld - 7 and a.day <= d.ld and a.count > 0),
         (select count(*)::int from progress g where g.user_id = d.id and g.item_key like 'a:%' and g.done_at > now() - interval '7 days'),
         (select count(*)::int from progress g where g.user_id = d.id and g.item_key like 'p:%' and g.done_at > now() - interval '7 days'),
         (select count(*)::int from progress g where g.user_id = d.id and g.item_key like 'q:%' and g.done_at > now() - interval '7 days'),
         d.unsubscribe_token
  from due d
  join auth.users u on u.id = d.id;
$$;
revoke execute on function public.reminder_batch() from public, anon, authenticated;
grant execute on function public.reminder_batch() to service_role;

-- The one-click unsubscribe link in reminder emails. The token is the only key needed.
create or replace function public.unsubscribe_email(token uuid) returns boolean
  language plpgsql security definer set search_path = public as $$
declare
  n int;
begin
  update profiles set email_reminders = false, weekly_summary = false where unsubscribe_token = token;
  get diagnostics n = row_count;
  return n > 0;
end $$;
revoke execute on function public.unsubscribe_email(uuid) from public;
grant execute on function public.unsubscribe_email(uuid) to anon, authenticated, service_role;

-- ---------- account deletion ----------
-- A signed-in learner can delete their own account. Everything they own (profile, progress,
-- activity, comments, experiences, reports, push subscriptions) goes with it through the
-- "on delete cascade" foreign keys; extra articles they wrote as an admin stay, unattributed.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------- table grants (2026-12-11) ----------
-- Table access for the website's roles. Newer Supabase projects no longer give anon and
-- authenticated access to new tables by default, so Korkai grants exactly what it needs.
-- Row level security policies still decide which rows each person can see or change.
grant usage on schema public to anon, authenticated, service_role;

-- Signed-in learners: their own rows, as the policies allow.
grant select, insert, update, delete on
  public.profiles, public.progress, public.activity, public.comments, public.experiences,
  public.reports, public.content_items, public.push_subscriptions
  to authenticated;

-- Visitors: read what the policies make public (public progress, posts, published content).
grant select on public.progress, public.activity, public.comments, public.experiences, public.content_items to anon;

-- Server-side jobs (Edge Functions) use the service role.
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- ---------- points counted by the database (2026-12-11) ----------
-- Points, streaks and solved counts on profiles are worked out here from the progress and
-- activity rows, so nobody can send their own numbers. The browser only says what was done.
-- What each item is worth lives in public.item_points, loaded by the newest
-- supabase/migrations/*_item_points.sql (generated from the content by `npm run gen:points`).

create table if not exists public.item_points (
  item_key text primary key check (char_length(item_key) <= 120),
  kind text not null check (kind in ('article', 'concept', 'problem', 'quiz', 'placement', 'python')),
  -- Flat points, or for quizzes the points for each correct answer.
  points int not null check (points >= 0),
  -- Quizzes and the placement quiz: the number of questions, the most a score can be.
  max_score int check (max_score >= 0)
);
alter table public.item_points enable row level security;
drop policy if exists "item points readable" on public.item_points;
create policy "item points readable" on public.item_points for select using (true);
revoke all on public.item_points from anon, authenticated;
grant select on public.item_points to anon, authenticated;
grant all on public.item_points to service_role;

-- What one progress key is worth: its row in item_points, or for an article or quiz an admin
-- published (keys a:x/<module>/<slug> and q:x/<module>/<slug>) the 'a:x/*' or 'q:x/*' rule,
-- with the quiz's real question count. Unknown keys give no row, so they are worth nothing.
create or replace function public.item_rule(p_key text, out kind text, out points int, out max_score int)
  language plpgsql stable set search_path = public as $$
declare
  m text[];
begin
  select ip.kind, ip.points, ip.max_score into kind, points, max_score
    from item_points ip where ip.item_key = p_key and ip.item_key not like '%*';
  if found then return; end if;
  m := regexp_match(p_key, '^([aq]):x/([a-z0-9-]{1,40})/([a-z0-9-]{1,80})$');
  if m is null then return; end if;
  select t.kind, t.points, case when t.kind = 'quiz' then jsonb_array_length(c.quiz) end
    into kind, points, max_score
    from content_items c join item_points t on t.item_key = m[1] || ':x/*'
    where c.module_id = m[2] and c.slug = m[3] and c.published;
end $$;

-- Points for one progress row. A quiz scores its stored best score, never more than its
-- real number of questions.
create or replace function public.item_value(p_key text, p_score int) returns int
  language sql stable set search_path = public as $$
  select coalesce(case when r.kind = 'quiz'
                       then least(greatest(coalesce(p_score, 0), 0), coalesce(r.max_score, 0)) * r.points
                       else r.points end, 0)
  from public.item_rule(p_key) r;
$$;
-- Harmless lookups (they show only what item_points and published content already show);
-- the progress check below runs them as the signed-in learner.
grant execute on function public.item_rule(text) to anon, authenticated;
grant execute on function public.item_value(text, int) to anon, authenticated;

-- Progress rows are tidied on the way in: a quiz's question count is the real one, its score
-- stays between 0 and that count, and nothing is finished in the future.
create or replace function public.guard_progress() returns trigger language plpgsql set search_path = public as $$
declare
  r record;
begin
  new.done_at := least(new.done_at, now());
  select * into r from public.item_rule(new.item_key);
  if r.max_score is not null then
    new.max_score := r.max_score;
    new.score := least(greatest(coalesce(new.score, 0), 0), r.max_score);
  elsif new.score is not null then
    new.score := greatest(new.score, 0);
    new.max_score := greatest(coalesce(new.max_score, new.score), new.score);
  end if;
  return new;
end $$;
drop trigger if exists guard_progress on public.progress;
create trigger guard_progress before insert or update on public.progress
  for each row execute function public.guard_progress();

-- The day it is now for a learner, in the time zone on their profile.
create or replace function public.learner_today(uid uuid) returns date
  language sql stable security definer set search_path = public as $$
  select (now() at time zone coalesce((select time_zone from profiles where id = uid), 'UTC'))::date;
$$;
revoke execute on function public.learner_today(uuid) from public, anon, authenticated;

-- Activity can only be recorded for yesterday, today or tomorrow in the learner's time zone
-- (one day either side covers clocks and time zones that are a little off). Rows for other
-- days are skipped without an error, so the app's usual "save everything" upsert still works,
-- and old days cannot be filled in afterwards to make up a streak.
create or replace function public.guard_activity() returns trigger language plpgsql set search_path = public as $$
declare
  today date;
begin
  if coalesce(auth.role(), '') = 'service_role' or current_user in ('postgres', 'supabase_admin') then
    return new;
  end if;
  today := (now() at time zone coalesce((select p.time_zone from profiles p where p.id = new.user_id), 'UTC'))::date;
  new.count := least(new.count, 1000);
  if tg_op = 'INSERT' then
    if new.day not between today - 1 and today + 1 then return null; end if;
  elsif new.day is distinct from old.day or old.day not between today - 1 and today + 1 then
    new.day := old.day;
    new.count := old.count;
  end if;
  return new;
end $$;
drop trigger if exists guard_activity on public.activity;
create trigger guard_activity before insert or update on public.activity
  for each row execute function public.guard_activity();

-- Recounts one learner's points, solved problems and streaks into their profile.
create or replace function public.recompute_user_stats(uid uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare
  today date;
  pts int;
  nsolved int;
  cur int;
  best int;
begin
  if not exists (select 1 from profiles where id = uid) then return; end if;
  -- Until the item list is loaded, leave everyone's numbers as they are.
  if not exists (select 1 from item_points) then return; end if;
  today := public.learner_today(uid);
  select coalesce(sum(public.item_value(g.item_key, g.score)), 0),
         count(*) filter (where ip.kind = 'problem')
    into pts, nsolved
    from progress g left join item_points ip on ip.item_key = g.item_key and ip.item_key not like '%*'
    where g.user_id = uid;
  -- Runs of consecutive active days. The current streak is the run that reaches yesterday or later.
  with days as (
    select day from activity where user_id = uid and count > 0 and day <= today + 1
  ), runs as (
    select max(day) as last_day, count(*)::int as n
    from (select day, day - (row_number() over (order by day))::int as grp from days) d
    group by grp
  )
  select coalesce(max(n) filter (where last_day >= today - 1), 0), coalesce(max(n), 0)
    into cur, best from runs;
  perform set_config('learnd.recompute', 'on', true);
  update profiles
     set points = pts, solved = nsolved, streak = cur, longest_streak = greatest(best, cur)
   where id = uid
     and (points, solved, streak, longest_streak) is distinct from (pts, nsolved, cur, greatest(best, cur));
  perform set_config('learnd.recompute', 'off', true);
end $$;
revoke execute on function public.recompute_user_stats(uuid) from public, anon, authenticated;

-- Recounts everyone (after the item list changes). Run by migrations, not by the app.
create or replace function public.recompute_all_stats() returns int
  language plpgsql security definer set search_path = public as $$
declare
  u uuid;
  n int := 0;
begin
  for u in select id from profiles loop
    perform public.recompute_user_stats(u);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.recompute_all_stats() from public, anon, authenticated;

-- After any change to progress or activity, recount the learners it touched, once per statement.
create or replace function public.recompute_changed_users() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  u uuid;
begin
  for u in select distinct user_id from changed loop
    perform public.recompute_user_stats(u);
  end loop;
  return null;
end $$;
revoke execute on function public.recompute_changed_users() from public, anon, authenticated;
drop trigger if exists recompute_after_insert on public.progress;
create trigger recompute_after_insert after insert on public.progress
  referencing new table as changed for each statement execute function public.recompute_changed_users();
drop trigger if exists recompute_after_update on public.progress;
create trigger recompute_after_update after update on public.progress
  referencing new table as changed for each statement execute function public.recompute_changed_users();
drop trigger if exists recompute_after_delete on public.progress;
create trigger recompute_after_delete after delete on public.progress
  referencing old table as changed for each statement execute function public.recompute_changed_users();
drop trigger if exists recompute_after_insert on public.activity;
create trigger recompute_after_insert after insert on public.activity
  referencing new table as changed for each statement execute function public.recompute_changed_users();
drop trigger if exists recompute_after_update on public.activity;
create trigger recompute_after_update after update on public.activity
  referencing new table as changed for each statement execute function public.recompute_changed_users();
drop trigger if exists recompute_after_delete on public.activity;
create trigger recompute_after_delete after delete on public.activity
  referencing old table as changed for each statement execute function public.recompute_changed_users();

-- Learners cannot make themselves admins, unban themselves, or set their own points,
-- streaks or solved count (only the recount above may change those).
create or replace function public.protect_admin_flag() returns trigger language plpgsql as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' and current_user not in ('postgres', 'supabase_admin') then
    if tg_op = 'INSERT' then
      new.is_admin := false;
      new.banned := false;
      new.points := 0;
      new.streak := 0;
      new.longest_streak := 0;
      new.solved := 0;
    else
      new.is_admin := old.is_admin;
      new.banned := old.banned;
      if coalesce(current_setting('learnd.recompute', true), '') <> 'on' then
        new.points := old.points;
        new.streak := old.streak;
        new.longest_streak := old.longest_streak;
        new.solved := old.solved;
      end if;
    end if;
  end if;
  return new;
end $$;

-- What anyone can see about a public profile. A streak shows as 0 once a day has been missed,
-- even if the learner has not been back since.
create or replace view public.public_profiles as
  select p.id, p.handle, p.display_name, p.roles, p.level, p.points,
         case when exists (select 1 from public.activity a
                           where a.user_id = p.id and a.count > 0
                             and a.day >= (now() at time zone p.time_zone)::date - 1)
              then p.streak else 0 end as streak,
         p.longest_streak, p.solved, p.created_at
  from public.profiles p
  where p.is_public and p.handle is not null and not p.banned;
grant select on public.public_profiles to anon, authenticated;

-- Your own place in the one global ranking (public profiles only), with your own counted
-- points, streak and solved problems (also when your profile is private).
create or replace function public.my_rank() returns json
  language plpgsql stable security definer set search_path = public as $$
declare
  me record;
  mine record;
  total int;
begin
  select count(*) into total from public_profiles where points > 0;
  select p.points,
         case when exists (select 1 from activity a where a.user_id = p.id and a.count > 0
                             and a.day >= (now() at time zone p.time_zone)::date - 1)
              then p.streak else 0 end as streak,
         p.longest_streak, p.solved
    into mine from profiles p where p.id = auth.uid();
  select id, points, solved into me from public_profiles where id = auth.uid();
  return json_build_object(
    'of', total,
    'rank', case when me.id is null then null else (
      select count(*) + 1 from public_profiles pp
      where pp.points > me.points or (pp.points = me.points and pp.solved > me.solved)) end,
    'points', mine.points, 'streak', mine.streak, 'longest', mine.longest_streak, 'solved', mine.solved);
end $$;
grant execute on function public.my_rank() to authenticated;

-- Count everyone once with the new rules (does nothing until the item list is loaded).
select public.recompute_all_stats();
-- Then load the item list: paste the newest supabase/migrations/*_item_points.sql and run it.
