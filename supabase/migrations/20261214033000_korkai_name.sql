-- LearnD is now Korkai. Authors with a private profile now show as "A Korkai learner".
-- Same columns as before, so the views keep their grants.
create or replace view public.comments_public as
  select c.id, c.target, c.body, c.created_at, c.edited_at,
         pp.handle as author_handle,
         coalesce(pp.display_name, pp.handle, 'A Korkai learner') as author_name,
         coalesce(c.user_id = auth.uid(), false) as mine
  from public.comments c
  left join public.public_profiles pp on pp.id = c.user_id
  where not c.hidden;

create or replace view public.experiences_public as
  select e.id, e.company, e.role, e.year, e.location, e.result, e.difficulty, e.rounds, e.body, e.created_at, e.edited_at,
         pp.handle as author_handle,
         coalesce(pp.display_name, pp.handle, 'A Korkai learner') as author_name,
         coalesce(e.user_id = auth.uid(), false) as mine
  from public.experiences e
  left join public.public_profiles pp on pp.id = e.user_id
  where not e.hidden;
