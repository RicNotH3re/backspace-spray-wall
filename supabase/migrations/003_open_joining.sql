-- Joining no longer takes a gym code: anyone who signs in with Google can join.
-- The owner can still block people.

drop function join_gym(text, text, text);
-- `code` is ignored. Phones that still have the old site open send it.
create function join_gym(name text, doodle text, code text default null) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first.'; end if;
  insert into profiles (id, name, doodle, is_owner)
  select me, tidy_name(join_gym.name), left(join_gym.doodle, 20), g.owner_email <> '' and lower(g.owner_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  from gym g
  on conflict (id) do nothing;
end $$;
revoke all on function join_gym(text, text, text) from public, anon, authenticated;
grant execute on function join_gym(text, text, text) to authenticated;

drop function get_gym_code();
drop function set_gym_code(text);
drop table code_tries;
alter table gym drop column code;
