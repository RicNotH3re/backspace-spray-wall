import { beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { openDb, uuid, type Person } from './db.ts';

type Db = Awaited<ReturnType<typeof openDb>>;
let db: Db['db'], as: Db['as'], person: Db['person'], reset: Db['reset'];
let owner: Person, jas: Person, wei: Person, stranger: Person;
const WALL = uuid(100), WALL2 = uuid(200), CLIMB = uuid(500);
const H = [1, 2, 3, 4, 5, 6].map((n) => uuid(300 + n));
const square = (x: number) => [[x, 0], [x + 10, 0], [x + 10, 10], [x, 10]];
const roles = (...r: string[]) => JSON.stringify(r.map((role, i) => ({ holdId: H[i], role })));
const good = roles('start', 'hand', 'foot', 'top');

const makeWall = async (id: string, holdIds: string[]) => {
  await as(owner, 'select create_wall($1, $2, $3, 2000, 1500)', [id, `${id}/photo.jpg`, `${id}/thumb.jpg`]);
  await as(owner, 'select save_holds($1, $2, $3)', [id, JSON.stringify(holdIds.map((h, i) => ({ id: h, outline: square(i * 20), source: 'ai' }))), []]);
};
const save = (who: Person | null, over: Partial<{ id: string; wall: string; name: string; grade: number; feet: string; note: string; holds: string; publish: boolean; day: string | null }> = {}) => {
  const c = { id: CLIMB, wall: WALL, name: 'Slow Burn 2.0', grade: 4, feet: 'follow', note: '', holds: good, publish: true, day: null, ...over };
  return as(who, 'select save_climb($1,$2,$3,$4,$5,$6,$7,$8,$9)', [c.id, c.wall, c.name, c.grade, c.feet, c.note, c.holds, c.publish, c.day]);
};
const log = (who: Person | null, tries = 1, sent = true, day = '2026-12-23') => as(who, 'select set_log($1, $2, $3, $4)', [CLIMB, day, tries, sent]);
const vote = (who: Person, grade: number | null, stars: number | null) => as(who, 'select set_vote($1, $2, $3)', [CLIMB, grade, stars]);
const count = async (who: Person | null, table: string) => (await as<{ n: number }>(who, `select count(*)::int as n from ${table}`))[0].n;

beforeAll(async () => {
  ({ db, as, person, reset } = await openDb());
});
beforeEach(async () => {
  await reset();
  owner = await person(1, 'Owner@Example.com');
  jas = await person(2, 'jas@example.com');
  wei = await person(3, 'wei@example.com');
  stranger = await person(4, 'stranger@example.com');
  await as(owner, `select join_gym('Sam', 'frog')`);
  await as(jas, `select join_gym('jas', 'horns')`);
  await as(wei, `select join_gym('wei', 'star')`);
  await makeWall(WALL, H);
  await as(owner, 'select publish_wall($1)', [WALL]);
});

describe('joining', () => {
  test('the owner email becomes owner, nobody else does', async () => {
    expect(await as(null, 'select name, is_owner from profiles order by is_owner desc, name')).toEqual([{ name: 'Sam', is_owner: true }, { name: 'jas', is_owner: false }, { name: 'wei', is_owner: false }]);
  });
  test('anyone signed in can join, as a climber and never as the owner', async () => {
    await as(stranger, `select join_gym('mei', 'bat')`);
    expect(await as(stranger, 'select my_profile() as me')).toEqual([{ me: { id: stranger.id, name: 'mei', doodle: 'bat', isOwner: false } }]);
  });
  test('joining again changes nothing, and does not let a blocked climber back in', async () => {
    await as(owner, 'select set_blocked($1, true)', [jas.id]);
    await as(jas, `select join_gym('new name', 'bat')`);
    await expect(log(jas)).rejects.toThrow('This account is blocked. Ask at the gym.');
    expect(await as(null, 'select name from profiles where id = $1', [jas.id])).toEqual([{ name: 'jas' }]);
  });
  test('a phone still on the old site, which sends a gym code, can join too', async () => {
    await as(stranger, `select join_gym(code => 'whatever', name => 'mei', doodle => 'bat')`);
    expect(await count(null, 'profiles')).toBe(4);
  });
  test('nothing about gym codes is left', async () => {
    expect((await db.query(`select proname from pg_proc where proname like '%gym_code%'`)).rows).toEqual([]);
    expect((await db.query(`select column_name from information_schema.columns where table_schema = 'public' and (table_name = 'code_tries' or column_name = 'code')`)).rows).toEqual([]);
  });
  test('nobody can make themselves owner or unblock themselves', async () => {
    await expect(as(jas, 'update profiles set is_owner = true where id = $1', [jas.id])).rejects.toThrow(/permission denied/);
    await expect(as(jas, 'select set_blocked($1, false)', [jas.id])).rejects.toThrow('Only the owner can do that.');
  });
  test('a visitor can’t join', async () => {
    await expect(as(null, `select join_gym('x', 'frog')`)).rejects.toThrow(/permission denied/);
  });
  test('names are 1 to 40 characters', async () => {
    await expect(as(jas, `select update_profile('  ', 'frog')`)).rejects.toThrow('Add a name first.');
    await expect(as(jas, `select update_profile($1, 'frog')`, ['a'.repeat(41)])).rejects.toThrow('Keep the name to 40 characters.');
  });
});

describe('what people can see', () => {
  test('a visitor sees climbs that are up, not drafts, draft walls or the owner’s email', async () => {
    await save(jas);
    await save(jas, { id: uuid(501), publish: false });
    await makeWall(WALL2, [uuid(401)]);
    expect(await count(null, 'climbs')).toBe(1);
    expect(await count(null, 'climb_holds')).toBe(4);
    expect(await count(null, 'walls')).toBe(1);
    expect(await count(null, 'holds')).toBe(6);
    await expect(count(null, 'gym')).rejects.toThrow(/permission denied/);
    await expect(count(jas, 'gym')).rejects.toThrow(/permission denied/);
  });
  test('a draft is only seen by its setter', async () => {
    await save(jas, { publish: false });
    expect([await count(jas, 'climbs'), await count(wei, 'climbs'), await count(owner, 'climbs')]).toEqual([1, 0, 0]);
    expect([await count(jas, 'climb_holds'), await count(wei, 'climb_holds')]).toEqual([4, 0]);
  });
  test('the owner sees a draft wall and its holds', async () => {
    await makeWall(WALL2, [uuid(401)]);
    expect([await count(owner, 'walls'), await count(jas, 'walls'), await count(jas, 'holds')]).toEqual([2, 1, 6]);
  });
  test('who is blocked is only shown to the owner', async () => {
    await expect(as(jas, 'select blocked from profiles')).rejects.toThrow(/permission denied/);
    await expect(as(jas, 'select climbers_json()')).rejects.toThrow('Only the owner can do that.');
    await as(owner, 'select set_blocked($1, true)', [jas.id]);
    const [{ d }] = await as<{ d: { name: string; blocked: boolean }[] }>(owner, 'select climbers_json() as d');
    expect(d.map((p) => [p.name, p.blocked])).toEqual([['jas', true], ['Sam', false], ['wei', false]]);
  });
  test('nobody can read emails', async () => {
    const cols = await db.query<{ column_name: string }>(`select column_name from information_schema.columns where table_schema = 'public' and table_name = 'profiles'`);
    expect(cols.rows.map((c) => c.column_name)).not.toContain('email');
  });
});

describe('setting', () => {
  test('needs an account that has joined', async () => {
    await expect(save(null)).rejects.toThrow(/permission denied/);
    await expect(save(stranger)).rejects.toThrow('Join the gym first.');
  });
  test.each([
    ['no start', { holds: roles('hand', 'top') }, 'Pick a start hold first.'],
    ['no top', { holds: roles('start', 'hand') }, 'Pick a top hold first.'],
    ['three starts', { holds: roles('start', 'start', 'start', 'top') }, 'Two start holds at most.'],
    ['three tops', { holds: roles('start', 'top', 'top', 'top') }, 'Two top holds at most.'],
    ['an empty name', { name: '   ' }, 'Add a name first.'],
    ['a long name', { name: 'a'.repeat(41) }, 'Keep the name to 40 characters.'],
    ['a grade off the scale', { grade: 18 }, 'Pick a grade from V0 to V17.'],
    ['a hold from another wall', { holds: JSON.stringify([{ holdId: uuid(999), role: 'start' }, { holdId: H[0], role: 'top' }]) }, 'One of those holds is not on this wall. Reload and try again.'],
  ])('can’t go up with %s', async (_what, over, message) => {
    await expect(save(jas, over)).rejects.toThrow(message);
    expect(await count(jas, 'climbs')).toBe(0);
  });
  test('two starts and two tops are fine', async () => {
    await save(jas, { holds: roles('start', 'start', 'top', 'top') });
    expect(await count(null, 'climbs')).toBe(1);
  });
  test('a draft can be half done', async () => {
    await save(jas, { publish: false, holds: roles('hand'), name: '' });
    expect(await count(jas, 'climbs')).toBe(1);
  });
  test('saving twice makes one climb', async () => {
    await save(jas);
    await save(jas);
    expect(await count(null, 'climbs')).toBe(1);
    expect(await count(null, 'climb_holds')).toBe(4);
  });
  test('names are kept as plain text', async () => {
    await save(jas, { name: '<script>alert(1)</script>' });
    expect(await as(null, 'select name from climbs')).toEqual([{ name: '<script>alert(1)</script>' }]);
  });
  test('only the owner can back-date a climb', async () => {
    await save(owner, { day: '2026-12-01' });
    await save(jas, { id: uuid(501), day: '2026-12-01' });
    const rows = await as<{ id: string; old: boolean }>(null, `select id, created_at < '2026-12-02' as old from climbs`);
    expect(rows.find((r) => r.id === CLIMB)?.old).toBe(true);
    expect(rows.find((r) => r.id === uuid(501))?.old).toBe(false);
  });
});

describe('changing and deleting climbs', () => {
  test('is for its setter and the owner', async () => {
    await save(jas);
    await expect(save(wei, { name: 'Mine now' })).rejects.toThrow('Only the setter can change this climb.');
    await expect(as(wei, 'select delete_climb($1)', [CLIMB])).rejects.toThrow('Only the setter can delete this climb.');
    await save(owner, { name: 'Fixed' });
    expect(await as(null, 'select name, setter_id from climbs')).toEqual([{ name: 'Fixed', setter_id: jas.id }]);
    await as(owner, 'select delete_climb($1)', [CLIMB]);
    expect(await count(null, 'climbs')).toBe(0);
  });
  test('after someone else logs it, the setter can only change the name and note', async () => {
    await save(jas);
    await log(jas);
    await save(jas, { grade: 5 });
    await log(wei, 2, false);
    await save(jas, { name: 'New name', note: 'Gaston catch', grade: 5 });
    const locked = 'Someone has logged this climb, so only its name and note can change.';
    await expect(save(jas, { grade: 6 })).rejects.toThrow(locked);
    await expect(save(jas, { grade: 5, feet: 'any' })).rejects.toThrow(locked);
    await expect(save(jas, { grade: 5, holds: roles('start', 'hand', 'hand', 'top') })).rejects.toThrow(locked);
    await expect(save(jas, { grade: 5, publish: false })).rejects.toThrow(locked);
    await expect(as(jas, 'select delete_climb($1)', [CLIMB])).rejects.toThrow('Someone has logged this climb. Ask the owner to delete it.');
    await save(owner, { grade: 6 });
    expect(await as(null, 'select name, grade from climbs')).toEqual([{ name: 'Slow Burn 2.0', grade: 6 }]);
  });
  test('a climb can’t be moved to another wall', async () => {
    await save(jas);
    await makeWall(WALL2, [uuid(401), uuid(402)]);
    await as(owner, 'select publish_wall($1)', [WALL2]);
    await expect(save(jas, { wall: WALL2, holds: JSON.stringify([{ holdId: uuid(401), role: 'start' }, { holdId: uuid(402), role: 'top' }]) })).rejects.toThrow();
  });
});

describe('logging', () => {
  test('keeps one row a day, and 0 tries clears it', async () => {
    await save(jas);
    await log(wei, 2, false);
    await log(wei, 3, true);
    expect(await as(null, 'select tries, sent from logs')).toEqual([{ tries: 3, sent: true }]);
    await log(wei, 0, false);
    expect(await count(null, 'logs')).toBe(0);
  });
  test('needs an account, sane tries, a climb that is up, and a day that is not in the future', async () => {
    await save(jas);
    await expect(log(stranger)).rejects.toThrow('Join the gym first.');
    await expect(log(wei, -1)).rejects.toThrow('Tries go from 0 to 999.');
    await expect(log(wei, 0, true)).rejects.toThrow('A send takes at least one try.');
    await expect(log(wei, 1, true, '2099-01-01')).rejects.toThrow('That day has not happened yet.');
    await save(jas, { id: uuid(501), publish: false });
    await expect(as(jas, 'select set_log($1, $2, 1, true)', [uuid(501), '2026-12-23'])).rejects.toThrow('That climb is gone.');
  });
  test('only people who sent it can vote, and clearing the send clears the vote', async () => {
    await save(jas);
    await log(wei, 2, false);
    await expect(vote(wei, 5, 4)).rejects.toThrow('Send it first, then vote.');
    await log(wei, 2, true);
    await vote(wei, 5, 4);
    await vote(wei, 6, null);
    expect(await as(null, 'select grade, stars from votes')).toEqual([{ grade: 6, stars: null }]);
    await log(wei, 2, false);
    expect(await count(null, 'votes')).toBe(0);
  });
  test('the setter’s vote keeps the stars only', async () => {
    await save(jas);
    await log(jas);
    await vote(jas, 9, 3);
    expect(await as(null, 'select grade, stars from votes')).toEqual([{ grade: null, stars: 3 }]);
  });
  test('nobody can write to the tables directly', async () => {
    await save(jas);
    await expect(as(wei, `insert into logs (climb_id, climber_id, day, tries, sent) values ($1, $2, '2026-12-23', 1, true)`, [CLIMB, jas.id])).rejects.toThrow(/permission denied/);
    await expect(as(wei, 'delete from climbs')).rejects.toThrow(/permission denied/);
  });
});

describe('walls', () => {
  test('are the owner’s alone', async () => {
    for (const [sql, args] of [['select create_wall($1, $2, $2, 10, 10)', [uuid(7), 'x']], ['select publish_wall($1)', [WALL]], ['select archive_wall($1)', [WALL]], ['select delete_wall($1)', [WALL]], ['select save_holds($1, $2, $3)', [WALL, '[]', []]]] as const) {
      await expect(as(jas, sql, [...args])).rejects.toThrow('Only the owner can do that.');
    }
  });
  test('publishing a new one archives the old one', async () => {
    await save(jas);
    await log(wei);
    await makeWall(WALL2, [uuid(401)]);
    await as(owner, 'select publish_wall($1)', [WALL2]);
    expect(await as(null, 'select id, status from walls order by id')).toEqual([{ id: WALL, status: 'archived' }, { id: WALL2, status: 'live' }]);
    expect(await count(null, 'climbs')).toBe(1);
    expect(await count(null, 'logs')).toBe(1);
  });
  test('nothing new on an archived wall', async () => {
    await save(jas);
    await as(owner, 'select archive_wall($1)', [WALL]);
    const old = 'That wall is archived. You can look, but not log.';
    await expect(log(wei)).rejects.toThrow(old);
    await expect(save(jas, { id: uuid(501) })).rejects.toThrow(old);
    await expect(as(jas, `select add_hold($1, $2, $3, 'drawn')`, [uuid(310), WALL, JSON.stringify(square(0))])).rejects.toThrow(old);
  });
  test('an empty wall can’t be published', async () => {
    await as(owner, 'select create_wall($1, $2, $2, 10, 10)', [WALL2, 'x']);
    await expect(as(owner, 'select publish_wall($1)', [WALL2])).rejects.toThrow('This wall has no holds yet.');
  });
  test('the owner can fill a draft wall with climbs before it goes live', async () => {
    await makeWall(WALL2, [uuid(401), uuid(402)]);
    const holds = JSON.stringify([{ holdId: uuid(401), role: 'start' }, { holdId: uuid(402), role: 'top' }]);
    await save(owner, { wall: WALL2, holds });
    expect(await count(null, 'climbs')).toBe(0);
    await expect(save(jas, { id: uuid(502), wall: WALL2, holds })).rejects.toThrow('That wall is not up yet.');
    await as(owner, 'select publish_wall($1)', [WALL2]);
    expect(await count(null, 'climbs')).toBe(1);
  });
});

describe('holds', () => {
  test('anyone who joined can add a missing one to the live wall', async () => {
    await as(jas, `select add_hold($1, $2, $3, 'drawn')`, [uuid(310), WALL, JSON.stringify(square(200))]);
    expect(await as(null, 'select area::int as area, created_by from holds where id = $1', [uuid(310)])).toEqual([{ area: 100, created_by: jas.id }]);
    await expect(as(stranger, `select add_hold($1, $2, $3, 'drawn')`, [uuid(311), WALL, JSON.stringify(square(0))])).rejects.toThrow('Join the gym first.');
  });
  test('need a real outline', async () => {
    for (const bad of ['[]', '[[1,2],[3,4]]', '"x"', '[[1,2],[3,"a"],[5,6]]', '[[0,0],[0,0],[0,0]]']) {
      await expect(as(jas, `select add_hold($1, $2, $3, 'drawn')`, [uuid(311), WALL, bad])).rejects.toThrow('That outline is too small. Draw around the whole hold.');
    }
  });
  test('one used in a climb can be reshaped but not deleted', async () => {
    await save(jas);
    await as(owner, 'select save_holds($1, $2, $3)', [WALL, JSON.stringify([{ id: H[0], outline: square(5), source: 'drawn' }]), []]);
    expect(await as(null, 'select outline from holds where id = $1', [H[0]])).toEqual([{ outline: square(5) }]);
    await expect(as(owner, 'select save_holds($1, $2, $3)', [WALL, '[]', [H[0]]])).rejects.toThrow('A hold that is part of a climb can’t be deleted.');
    await as(owner, 'select save_holds($1, $2, $3)', [WALL, '[]', [H[5]]]);
    expect(await count(null, 'holds')).toBe(5);
  });
});

test('a blocked climber can look but not write', async () => {
  await save(jas);
  await as(owner, 'select set_blocked($1, true)', [jas.id]);
  expect(await count(jas, 'climbs')).toBe(1);
  await expect(log(jas)).rejects.toThrow('This account is blocked. Ask at the gym.');
  await expect(as(owner, 'select set_blocked($1, true)', [owner.id])).rejects.toThrow('You can’t block yourself.');
});

describe('reading a wall in one go', () => {
  const wallData = async (who: Person | null, id: string | null = null) => (await as<{ d: any }>(who, 'select wall_data($1) as d', [id]))[0].d;
  test('gives the live wall with its climbs, and drafts only to their setter', async () => {
    await save(jas);
    await save(jas, { id: uuid(501), name: 'Half done', publish: false });
    await log(wei, 2, true);
    await vote(wei, 5, 4);
    const d = await wallData(null);
    expect(d.wall).toMatchObject({ id: WALL, status: 'live', photo: `${WALL}/photo.jpg`, width: 2000, height: 1500, archivedAt: null });
    expect(d.holds).toHaveLength(6);
    expect(d.holds[0]).toMatchObject({ wallId: WALL, outline: expect.any(Array), area: 100, source: 'ai' });
    expect(d.climbs).toEqual([expect.objectContaining({ id: CLIMB, wallId: WALL, setterId: jas.id, name: 'Slow Burn 2.0', grade: 4, feet: 'follow', note: '', status: 'up', holds: expect.arrayContaining([{ holdId: H[0], role: 'start' }]) })]);
    expect(d.logs).toEqual([{ id: expect.any(String), climbId: CLIMB, climberId: wei.id, day: '2026-12-23', tries: 2, sent: true }]);
    expect(d.votes).toEqual([{ climbId: CLIMB, climberId: wei.id, grade: 5, stars: 4 }]);
    expect(d.profiles.map((p: any) => p.name).sort()).toEqual(['jas', 'wei']);
    expect((await wallData(jas)).climbs).toHaveLength(2);
    expect((await wallData(wei)).climbs).toHaveLength(1);
  });
  test('is empty when there is no live wall, or it is someone else’s draft', async () => {
    await makeWall(WALL2, [uuid(401)]);
    expect(await wallData(jas, WALL2)).toBeNull();
    expect((await wallData(owner, WALL2)).wall.status).toBe('draft');
    await as(owner, 'select archive_wall($1)', [WALL]);
    expect(await wallData(jas)).toBeNull();
  });
  test('never drops logs, however many there are', async () => {
    await save(jas);
    await db.query(`insert into logs (climb_id, climber_id, day, tries, sent) select $1, $2, date '2020-01-01' + n, 1, true from generate_series(1, 2500) n`, [CLIMB, wei.id]);
    expect((await wallData(null)).logs).toHaveLength(2500);
  });
});

test('a climber’s page covers old walls too', async () => {
  await save(jas);
  await log(jas, 1, true);
  await makeWall(WALL2, [uuid(401), uuid(402)]);
  await as(owner, 'select publish_wall($1)', [WALL2]);
  const [{ d }] = await as<{ d: any }>(null, 'select climber_data($1) as d', [jas.id]);
  expect(d.profile).toEqual({ id: jas.id, name: 'jas', doodle: 'horns', isOwner: false });
  expect(d.climbs.map((c: any) => c.id)).toEqual([CLIMB]);
  expect(d.logs).toHaveLength(1);
  expect((await as<{ d: any }>(null, 'select climber_data($1) as d', [uuid(77)]))[0].d).toBeNull();
});

test('a link to a climb finds its wall, unless it is someone else’s draft', async () => {
  await save(jas, { publish: false });
  const wallOf = async (who: Person | null) => (await as<{ w: string | null }>(who, 'select climb_wall($1) as w', [CLIMB]))[0].w;
  expect(await wallOf(null)).toBeNull();
  await save(jas);
  expect(await wallOf(null)).toBe(WALL);
});

test('the list of walls counts climbs that are up', async () => {
  await save(jas);
  await save(jas, { id: uuid(501), publish: false });
  await makeWall(WALL2, [uuid(401)]);
  const list = async (who: Person | null) => (await as<{ d: any }>(who, 'select wall_list() as d'))[0].d;
  expect(await list(null)).toEqual([expect.objectContaining({ id: WALL, climbs: 1 })]);
  expect(await list(owner)).toHaveLength(2);
});

test('my profile, or nothing before joining', async () => {
  expect((await as<{ d: any }>(owner, 'select my_profile() as d'))[0].d).toEqual({ id: owner.id, name: 'Sam', doodle: 'frog', isOwner: true });
  expect((await as<{ d: any }>(stranger, 'select my_profile() as d'))[0].d).toBeNull();
});

test('a backup has everything on the walls and no emails, for the owner only', async () => {
  await save(jas);
  await log(wei);
  const [{ d }] = await as<{ d: any }>(owner, 'select backup() as d');
  expect([d.walls.length, d.holds.length, d.climbs.length, d.logs.length, d.profiles.length]).toEqual([1, 6, 1, 1, 3]);
  expect(JSON.stringify(d)).not.toContain('@');
  await expect(as(jas, 'select backup()')).rejects.toThrow('Only the owner can do that.');
});
