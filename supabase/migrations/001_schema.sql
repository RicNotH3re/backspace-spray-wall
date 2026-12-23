-- Backspace spray wall.
-- The website can read these tables, but every change goes through a function
-- below that checks who is asking and whether the change is allowed.

create table profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null,
  doodle text not null,
  is_owner boolean not null default false,
  blocked boolean not null default false,
  joined_at timestamptz not null default now()
);

-- One row. Only the owner's functions read it.
create table gym (
  only_row boolean primary key default true check (only_row),
  code text not null default upper(substr(md5(random()::text), 1, 8)),
  owner_email text not null default ''
);
insert into gym default values;

create table code_tries (
  user_id uuid not null,
  at timestamptz not null default now()
);

create table walls (
  id uuid primary key,
  status text not null default 'draft' check (status in ('draft', 'live', 'archived')),
  photo text not null,
  thumb text not null,
  width int not null check (width > 0),
  height int not null check (height > 0),
  created_at timestamptz not null default now(),
  published_at timestamptz,
  archived_at timestamptz
);
create unique index one_live_wall on walls (status) where status = 'live';

create table holds (
  id uuid primary key,
  wall_id uuid not null references walls (id) on delete cascade,
  outline jsonb not null,
  area real not null,
  source text not null check (source in ('ai', 'tap', 'drawn')),
  created_by uuid references profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index on holds (wall_id);

create table climbs (
  id uuid primary key,
  wall_id uuid not null references walls (id) on delete cascade,
  setter_id uuid not null references profiles (id) on delete cascade,
  name text not null check (char_length(name) <= 40),
  grade int not null check (grade between 0 and 17),
  feet text not null check (feet in ('follow', 'any', 'campus')),
  note text not null default '' check (char_length(note) <= 200),
  status text not null check (status in ('draft', 'up')),
  created_at timestamptz not null default now()
);
create index on climbs (wall_id);
create index on climbs (setter_id);

create table climb_holds (
  climb_id uuid not null references climbs (id) on delete cascade,
  hold_id uuid not null references holds (id) on delete restrict,
  role text not null check (role in ('start', 'hand', 'foot', 'top')),
  primary key (climb_id, hold_id)
);
create index on climb_holds (hold_id);

create table logs (
  id uuid primary key default gen_random_uuid(),
  climb_id uuid not null references climbs (id) on delete cascade,
  climber_id uuid not null references profiles (id) on delete cascade,
  day date not null,
  tries int not null check (tries between 1 and 999),
  sent boolean not null,
  unique (climb_id, climber_id, day)
);
create index on logs (climber_id);

create table votes (
  climb_id uuid not null references climbs (id) on delete cascade,
  climber_id uuid not null references profiles (id) on delete cascade,
  grade int check (grade between 0 and 17),
  stars int check (stars between 1 and 5),
  primary key (climb_id, climber_id)
);

-- Who is asking ------------------------------------------------------------

create function is_owner() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from profiles where id = auth.uid() and is_owner and not blocked)
$$;

-- The signed-in climber, or a sentence saying why not.
create function need_member() returns uuid
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me profiles;
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null then raise exception 'Join the gym first.'; end if;
  if me.blocked then raise exception 'This account is blocked. Ask at the gym.'; end if;
  return me.id;
end $$;

create function need_owner() returns uuid
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not is_owner() then raise exception 'Only the owner can do that.'; end if;
  return auth.uid();
end $$;

create function tidy_name(raw text) returns text
language plpgsql immutable as $$
declare tidy text := btrim(regexp_replace(coalesce(raw, ''), '\s+', ' ', 'g'));
begin
  if tidy = '' then raise exception 'Add a name first.'; end if;
  if char_length(tidy) > 40 then raise exception 'Keep the name to 40 characters.'; end if;
  return tidy;
end $$;

-- The size of an outline. Refuses anything that is not a real shape.
create function outline_area(outline jsonb) returns real
language plpgsql immutable as $$
declare total float8 := 0; n int; a jsonb; b jsonb;
begin
  if jsonb_typeof(outline) = 'array' and jsonb_array_length(outline) between 3 and 400
    and not exists (
      select 1 from jsonb_array_elements(outline) p
      where jsonb_typeof(p) <> 'array' or jsonb_array_length(p) <> 2
        or jsonb_typeof(p -> 0) <> 'number' or jsonb_typeof(p -> 1) <> 'number'
    )
  then
    n := jsonb_array_length(outline);
    for i in 0 .. n - 1 loop
      a := outline -> i;
      b := outline -> ((i + 1) % n);
      total := total + (a ->> 0)::float8 * (b ->> 1)::float8 - (b ->> 0)::float8 * (a ->> 1)::float8;
    end loop;
  end if;
  if abs(total) / 2 < 20 then raise exception 'That outline is too small. Draw around the whole hold.'; end if;
  return abs(total) / 2;
end $$;

-- Joining ------------------------------------------------------------------

-- Gives back a sentence when the code is refused, so the try is still counted.
create function join_gym(code text, name text, doodle text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me uuid := auth.uid();
  owns boolean;
  tidy text := tidy_name(join_gym.name);
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if exists (select 1 from profiles where id = me) then return null; end if;
  select owner_email <> '' and lower(owner_email) = lower(coalesce(auth.jwt() ->> 'email', '')) into owns from gym;
  if not owns then
    if (select count(*) from code_tries where user_id = me and at > now() - interval '1 hour') >= 10 then
      return 'Too many tries. Wait an hour, then try again.';
    end if;
    if upper(btrim(coalesce(join_gym.code, ''))) <> (select gym.code from gym) then
      insert into code_tries (user_id) values (me);
      return 'That code is not right. Ask at the gym.';
    end if;
  end if;
  insert into profiles (id, name, doodle, is_owner) values (me, tidy, left(join_gym.doodle, 20), owns);
  return null;
end $$;

create function update_profile(name text, doodle text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := need_member();
begin
  update profiles p set name = tidy_name(update_profile.name), doodle = left(update_profile.doodle, 20) where p.id = me;
end $$;

-- Climbs -------------------------------------------------------------------

create function save_climb(
  p_id uuid, p_wall uuid, p_name text, p_grade int, p_feet text, p_note text, p_holds jsonb, p_publish boolean, p_day date default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me uuid := need_member();
  boss boolean := is_owner();
  old climbs;
  wall_status text;
  tidy text;
  starts int; tops int;
  same_holds boolean;
begin
  select * into old from climbs where id = p_id for update;
  if old.id is not null then
    if old.setter_id <> me and not boss then raise exception 'Only the setter can change this climb.'; end if;
    if old.wall_id <> p_wall then raise exception 'That climb is on another wall.'; end if;
  end if;

  select status into wall_status from walls where id = p_wall;
  if wall_status is null then raise exception 'That wall is gone.'; end if;
  if wall_status = 'archived' and not (boss and old.id is not null) then
    raise exception 'That wall is archived. You can look, but not log.';
  end if;
  if wall_status = 'draft' and not boss then raise exception 'That wall is not up yet.'; end if;

  if p_grade is null or p_grade not between 0 and 17 then raise exception 'Pick a grade from V0 to V17.'; end if;
  if char_length(coalesce(p_note, '')) > 200 then raise exception 'Keep the note to 200 characters.'; end if;

  if p_publish then
    tidy := tidy_name(p_name);
    select count(*) filter (where h ->> 'role' = 'start'), count(*) filter (where h ->> 'role' = 'top')
      into starts, tops from jsonb_array_elements(p_holds) h;
    if starts = 0 then raise exception 'Pick a start hold first.'; end if;
    if tops = 0 then raise exception 'Pick a top hold first.'; end if;
    if starts > 2 then raise exception 'Two start holds at most.'; end if;
    if tops > 2 then raise exception 'Two top holds at most.'; end if;
  else
    tidy := left(btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), 40);
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_holds) h
    where not exists (select 1 from holds where id = (h ->> 'holdId')::uuid and wall_id = p_wall)
  ) then
    raise exception 'One of those holds is not on this wall. Reload and try again.';
  end if;

  if old.id is not null and not boss and exists (select 1 from logs where climb_id = p_id and climber_id <> old.setter_id) then
    select not exists (
      (select hold_id, role from climb_holds where climb_id = p_id
        except select (h ->> 'holdId')::uuid, h ->> 'role' from jsonb_array_elements(p_holds) h)
      union all
      (select (h ->> 'holdId')::uuid, h ->> 'role' from jsonb_array_elements(p_holds) h
        except select hold_id, role from climb_holds where climb_id = p_id)
    ) into same_holds;
    if not same_holds or old.grade <> p_grade or old.feet <> p_feet or not p_publish then
      raise exception 'Someone has logged this climb, so only its name and note can change.';
    end if;
  end if;

  insert into climbs (id, wall_id, setter_id, name, grade, feet, note, status, created_at)
  values (p_id, p_wall, me, tidy, p_grade, p_feet, btrim(coalesce(p_note, '')), case when p_publish then 'up' else 'draft' end,
    case when boss and p_day is not null then p_day + time '12:00' + (select count(*) from climbs where wall_id = p_wall) * interval '1 second' else now() end)
  on conflict (id) do update set name = excluded.name, grade = excluded.grade, feet = excluded.feet, note = excluded.note, status = excluded.status;

  delete from climb_holds where climb_id = p_id;
  insert into climb_holds (climb_id, hold_id, role)
  select p_id, (h ->> 'holdId')::uuid, h ->> 'role' from jsonb_array_elements(p_holds) h;
  return p_id;
end $$;

create function delete_climb(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := need_member(); setter uuid;
begin
  select setter_id into setter from climbs where id = p_id;
  if setter is null then return; end if;
  if not is_owner() then
    if setter <> me then raise exception 'Only the setter can delete this climb.'; end if;
    if exists (select 1 from logs where climb_id = p_id and climber_id <> setter) then
      raise exception 'Someone has logged this climb. Ask the owner to delete it.';
    end if;
  end if;
  delete from climbs where id = p_id;
end $$;

-- Adds a hold the AI missed. Asking twice with one id adds it once.
create function add_hold(p_id uuid, p_wall uuid, p_outline jsonb, p_source text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := need_member(); wall_status text;
begin
  select status into wall_status from walls where id = p_wall;
  if wall_status is distinct from 'live' then raise exception 'That wall is archived. You can look, but not log.'; end if;
  insert into holds (id, wall_id, outline, area, source, created_by)
  values (p_id, p_wall, p_outline, outline_area(p_outline), p_source, me)
  on conflict (id) do nothing;
  return p_id;
end $$;

-- Tries and sends ----------------------------------------------------------

create function need_open_climb(p_climb uuid) returns climbs
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare c climbs; wall_status text;
begin
  select * into c from climbs where id = p_climb and status = 'up';
  if c.id is null then raise exception 'That climb is gone.'; end if;
  select status into wall_status from walls where id = c.wall_id;
  if wall_status <> 'live' then raise exception 'That wall is archived. You can look, but not log.'; end if;
  return c;
end $$;

create function set_log(p_climb uuid, p_day date, p_tries int, p_sent boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := need_member();
begin
  perform need_open_climb(p_climb);
  if p_tries is null or p_tries not between 0 and 999 then raise exception 'Tries go from 0 to 999.'; end if;
  if p_sent and p_tries = 0 then raise exception 'A send takes at least one try.'; end if;
  -- A day ahead of UTC is still today somewhere.
  if p_day > (now() at time zone 'utc')::date + 1 then raise exception 'That day has not happened yet.'; end if;
  if p_tries = 0 then
    delete from logs where climb_id = p_climb and climber_id = me and day = p_day;
  else
    insert into logs (climb_id, climber_id, day, tries, sent) values (p_climb, me, p_day, p_tries, p_sent)
    on conflict (climb_id, climber_id, day) do update set tries = excluded.tries, sent = excluded.sent;
  end if;
  if not exists (select 1 from logs where climb_id = p_climb and climber_id = me and sent) then
    delete from votes where climb_id = p_climb and climber_id = me;
  end if;
end $$;

create function set_vote(p_climb uuid, p_grade int, p_stars int) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := need_member(); c climbs := need_open_climb(p_climb);
begin
  if not exists (select 1 from logs where climb_id = p_climb and climber_id = me and sent) then
    raise exception 'Send it first, then vote.';
  end if;
  insert into votes (climb_id, climber_id, grade, stars)
  values (p_climb, me, case when c.setter_id = me then null else p_grade end, p_stars)
  on conflict (climb_id, climber_id) do update set grade = excluded.grade, stars = excluded.stars;
end $$;

-- The owner's tools --------------------------------------------------------

create function create_wall(p_id uuid, p_photo text, p_thumb text, p_width int, p_height int) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform need_owner();
  insert into walls (id, photo, thumb, width, height) values (p_id, p_photo, p_thumb, p_width, p_height) on conflict (id) do nothing;
  return p_id;
end $$;

create function save_holds(p_wall uuid, p_upsert jsonb, p_delete uuid[]) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := need_owner();
begin
  if (select status from walls where id = p_wall) is not distinct from 'archived' then
    raise exception 'That wall is archived. You can look, but not log.';
  end if;
  if exists (select 1 from climb_holds where hold_id = any (p_delete)) then
    raise exception 'A hold that is part of a climb can’t be deleted.';
  end if;
  delete from holds where wall_id = p_wall and id = any (p_delete);
  insert into holds (id, wall_id, outline, area, source, created_by)
  select (h ->> 'id')::uuid, p_wall, h -> 'outline', outline_area(h -> 'outline'), h ->> 'source', me from jsonb_array_elements(p_upsert) h
  on conflict (id) do update set outline = excluded.outline, area = excluded.area, source = excluded.source where holds.wall_id = p_wall;
end $$;

create function publish_wall(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform need_owner();
  if not exists (select 1 from walls where id = p_id) then raise exception 'That wall is gone.'; end if;
  if not exists (select 1 from holds where wall_id = p_id) then raise exception 'This wall has no holds yet.'; end if;
  update walls set status = 'archived', archived_at = now() where status = 'live' and id <> p_id;
  update walls set status = 'live', published_at = coalesce(published_at, now()), archived_at = null where id = p_id;
end $$;

create function archive_wall(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform need_owner();
  update walls set status = 'archived', archived_at = now() where id = p_id and status = 'live';
end $$;

create function delete_wall(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform need_owner();
  delete from climbs where wall_id = p_id;
  delete from walls where id = p_id;
end $$;

create function get_gym_code() returns text
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform need_owner();
  return (select code from gym);
end $$;

create function set_gym_code(p_code text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare tidy text := upper(btrim(coalesce(p_code, '')));
begin
  perform need_owner();
  if char_length(tidy) < 4 then raise exception 'Use at least 4 characters.'; end if;
  update gym set code = tidy where only_row;
end $$;

create function climbers_json() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform need_owner();
  return (select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'doodle', doodle, 'isOwner', is_owner, 'blocked', blocked) order by lower(name)) from profiles);
end $$;

create function set_blocked(p_climber uuid, p_blocked boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := need_owner();
begin
  if p_climber = me then raise exception 'You can’t block yourself.'; end if;
  update profiles set blocked = p_blocked where id = p_climber;
end $$;

-- Reading ------------------------------------------------------------------
-- Each of these gives back one JSON document, so nothing is cut off by a row
-- limit. They run as the person asking, so the policies at the end still apply.

create function wall_json(w walls) returns jsonb language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_object('id', w.id, 'status', w.status, 'photo', w.photo, 'thumb', w.thumb, 'width', w.width, 'height', w.height,
    'publishedAt', w.published_at, 'archivedAt', w.archived_at)
$$;

create function profile_json(p_id uuid) returns jsonb language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_object('id', id, 'name', name, 'doodle', doodle, 'isOwner', is_owner) from profiles where id = p_id
$$;

create function climbs_json(p_ids uuid[]) returns jsonb language sql stable set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'wallId', c.wall_id, 'setterId', c.setter_id, 'name', c.name, 'grade', c.grade,
    'feet', c.feet, 'note', c.note, 'status', c.status, 'createdAt', c.created_at,
    'holds', (select coalesce(jsonb_agg(jsonb_build_object('holdId', h.hold_id, 'role', h.role)), '[]') from climb_holds h where h.climb_id = c.id)
  ) order by c.created_at desc, c.id), '[]') from climbs c where c.id = any (p_ids)
$$;

create function logs_json(p_climbs uuid[], p_climber uuid default null) returns jsonb language sql stable set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'climbId', climb_id, 'climberId', climber_id, 'day', day, 'tries', tries, 'sent', sent) order by day, id), '[]')
  from logs where climb_id = any (p_climbs) and (p_climber is null or climber_id = p_climber)
$$;

create function votes_json(p_climbs uuid[]) returns jsonb language sql stable set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('climbId', climb_id, 'climberId', climber_id, 'grade', grade, 'stars', stars)), '[]')
  from votes where climb_id = any (p_climbs)
$$;

create function holds_json(p_wall uuid) returns jsonb language sql stable set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'wallId', wall_id, 'outline', outline, 'area', area, 'source', source, 'createdBy', created_by) order by created_at, id), '[]')
  from holds where wall_id = p_wall
$$;

-- Everything needed to show one wall. No id means the wall that is up now.
create function wall_data(p_wall uuid default null) returns jsonb
language plpgsql stable set search_path = public, pg_temp as $$
declare w walls; ids uuid[];
begin
  if p_wall is null then select * into w from walls where status = 'live';
  else select * into w from walls where id = p_wall;
  end if;
  if w.id is null then return null; end if;
  select coalesce(array_agg(id), '{}') into ids from climbs where wall_id = w.id;
  return jsonb_build_object(
    'wall', wall_json(w), 'holds', holds_json(w.id), 'climbs', climbs_json(ids), 'logs', logs_json(ids), 'votes', votes_json(ids),
    'profiles', (select coalesce(jsonb_agg(profile_json(p.id)), '[]') from profiles p where p.id in (
      select setter_id from climbs where wall_id = w.id union select climber_id from logs where climb_id = any (ids)))
  );
end $$;

-- One climber, with every climb they set or logged on any wall.
create function climber_data(p_climber uuid) returns jsonb
language plpgsql stable set search_path = public, pg_temp as $$
declare ids uuid[];
begin
  if not exists (select 1 from profiles where id = p_climber) then return null; end if;
  select coalesce(array_agg(id), '{}') into ids from climbs
    where setter_id = p_climber or id in (select climb_id from logs where climber_id = p_climber);
  return jsonb_build_object('profile', profile_json(p_climber), 'climbs', climbs_json(ids), 'logs', logs_json(ids, p_climber), 'votes', votes_json(ids));
end $$;

-- Which wall a climb is on, so a shared link works after a reset.
create function climb_wall(p_climb uuid) returns uuid language sql stable set search_path = public, pg_temp as $$
  select wall_id from climbs where id = p_climb
$$;

create function wall_list() returns jsonb language sql stable set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(wall_json(w) || jsonb_build_object('climbs', (select count(*) from climbs c where c.wall_id = w.id and c.status = 'up'))
    order by w.created_at desc), '[]') from walls w
$$;

create function my_profile() returns jsonb language sql stable set search_path = public, pg_temp as $$
  select profile_json(auth.uid())
$$;

-- Everything on the walls, for the owner to keep. Other people's drafts stay theirs.
create function backup() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := need_owner(); ids uuid[];
begin
  select coalesce(array_agg(id), '{}') into ids from climbs where status = 'up' or setter_id = me;
  return jsonb_build_object(
    'walls', (select coalesce(jsonb_agg(wall_json(w) order by w.created_at), '[]') from walls w),
    'holds', (select coalesce(jsonb_agg(h), '[]') from walls w, jsonb_array_elements(holds_json(w.id)) h),
    'climbs', climbs_json(ids), 'logs', logs_json(ids), 'votes', votes_json(ids),
    'profiles', (select coalesce(jsonb_agg(profile_json(p.id)), '[]') from profiles p)
  );
end $$;

-- Who can read what --------------------------------------------------------

revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

alter table profiles enable row level security;
alter table gym enable row level security;
alter table code_tries enable row level security;
alter table walls enable row level security;
alter table holds enable row level security;
alter table climbs enable row level security;
alter table climb_holds enable row level security;
alter table logs enable row level security;
alter table votes enable row level security;

grant select (id, name, doodle, is_owner, joined_at) on profiles to anon, authenticated;
grant select on walls, holds, climbs, climb_holds, logs, votes to anon, authenticated;
grant execute on function
  is_owner(), wall_json(walls), profile_json(uuid), climbs_json(uuid[]), logs_json(uuid[], uuid), votes_json(uuid[]), holds_json(uuid),
  wall_data(uuid), climber_data(uuid), climb_wall(uuid), wall_list(), my_profile()
to anon, authenticated;
grant execute on function
  join_gym(text, text, text), update_profile(text, text),
  save_climb(uuid, uuid, text, int, text, text, jsonb, boolean, date), delete_climb(uuid), add_hold(uuid, uuid, jsonb, text),
  set_log(uuid, date, int, boolean), set_vote(uuid, int, int),
  create_wall(uuid, text, text, int, int), save_holds(uuid, jsonb, uuid[]), publish_wall(uuid), archive_wall(uuid), delete_wall(uuid),
  backup(), get_gym_code(), set_gym_code(text), climbers_json(), set_blocked(uuid, boolean)
to authenticated;

create policy "names and doodles are public" on profiles for select using (true);
create policy "walls that are up, or the owner's drafts" on walls for select using (status <> 'draft' or (select is_owner()));
create policy "holds of walls you can see" on holds for select using (exists (select 1 from walls w where w.id = wall_id));
create policy "climbs that are up, or your own drafts" on climbs for select using (
  setter_id = (select auth.uid()) or (status = 'up' and exists (select 1 from walls w where w.id = wall_id))
);
create policy "holds of climbs you can see" on climb_holds for select using (exists (select 1 from climbs c where c.id = climb_id));
create policy "logs are public" on logs for select using (exists (select 1 from climbs c where c.id = climb_id));
create policy "votes are public" on votes for select using (exists (select 1 from climbs c where c.id = climb_id));
