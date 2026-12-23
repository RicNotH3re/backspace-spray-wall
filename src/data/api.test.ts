import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, test } from 'vitest';
import { Api, ApiError, readable } from './api.ts';
import { openDemo, type Demo } from './demo.ts';
import type { Point } from '../lib/types.ts';

const sql = readFileSync(new URL('../../supabase/migrations/001_schema.sql', import.meta.url), 'utf8');
const square = (x: number): Point[] => [[x, 0], [x + 30, 0], [x + 30, 30], [x, 30]];
let demo: Demo, api: Api;

describe('against the real rules', () => {
beforeEach(async () => {
  demo = await openDemo(sql, { code: 'CRIMP', ownerEmail: 'owner@example.com' });
  api = new Api(demo);
});

async function newWall() {
  const id = await api.createWall(new Blob(['p']), new Blob(['t']), 800, 600);
  const holds = [0, 1, 2].map((i) => ({ id: crypto.randomUUID(), outline: square(i * 50), source: 'ai' as const }));
  await api.saveHolds(id, holds, []);
  await api.publishWall(id);
  return { id, holds };
}

test('a whole evening: owner puts up a wall, a climber sets, another sends and votes', async () => {
  await demo.signInAs('owner@example.com');
  expect((await api.session())?.profile).toBeNull();
  await api.join('', 'Sam', 'frog');
  expect((await api.session())?.profile).toMatchObject({ name: 'Sam', isOwner: true });
  const { id: wallId, holds } = await newWall();

  await demo.signInAs('jas@example.com');
  await api.join('crimp', 'jas', 'horns');
  const missing = await api.addHold(wallId, square(300));
  const climbId = crypto.randomUUID();
  const input = { id: climbId, wallId, name: 'Rail Fail', grade: 3, feet: 'follow' as const, note: '', publish: true, holds: [{ holdId: holds[0].id, role: 'start' as const }, { holdId: missing.id, role: 'top' as const }] };
  await api.saveClimb(input);

  await demo.signInAs('wei@example.com');
  await api.join('CRIMP', 'wei', 'star');
  await api.setLog(climbId, '2026-12-23', 2, true);
  await api.setVote(climbId, 4, 5);

  await demo.signOut();
  const data = await api.loadWall('live');
  expect(data?.wall).toMatchObject({ id: wallId, status: 'live', width: 800, height: 600 });
  expect(data?.wall.photoUrl).toMatch(/^(blob:|https?:|data:)/);
  expect(data?.holds).toHaveLength(4);
  expect(data?.holds.find((h) => h.id === missing.id)).toMatchObject({ source: 'drawn', outline: square(300) });
  expect(data?.climbs.map((c) => c.name)).toEqual(['Rail Fail']);
  expect(data?.logs).toMatchObject([{ climbId, tries: 2, sent: true, day: '2026-12-23' }]);
  expect(data?.votes).toMatchObject([{ grade: 4, stars: 5 }]);
  const wei = data!.profiles.find((p) => p.name === 'wei')!;
  expect((await api.loadClimber(wei.id))?.logs).toHaveLength(1);
  expect(await api.listWalls()).toMatchObject([{ id: wallId, climbs: 1 }]);
});

test('a wrong gym code is an error with the sentence to show', async () => {
  await demo.signInAs('x@example.com');
  await expect(api.join('NOPE', 'x', 'frog')).rejects.toThrow(new ApiError('That code is not right. Ask at the gym.'));
});

test('no wall yet, no such climber', async () => {
  expect(await api.loadWall('live')).toBeNull();
  expect(await api.loadClimber(crypto.randomUUID())).toBeNull();
});

test('if the photo can’t be uploaded, no wall is made', async () => {
  await demo.signInAs('owner@example.com');
  await api.join('', 'Sam', 'frog');
  demo.upload = async () => { throw new TypeError('Failed to fetch'); };
  await expect(api.createWall(new Blob(['p']), new Blob(['t']), 800, 600)).rejects.toThrow('No signal. Nothing was lost, try again.');
  expect(await api.listWalls()).toEqual([]);
});

test('deleting a wall removes its photos', async () => {
  await demo.signInAs('owner@example.com');
  await api.join('', 'Sam', 'frog');
  const { id } = await newWall();
  expect(demo.photos.size).toBe(2);
  await api.deleteWall(id);
  expect(demo.photos.size).toBe(0);
  expect(await api.listWalls()).toEqual([]);
});

});

describe('what a climber reads when something fails', () => {
  test('our own sentences are kept', () => expect(readable({ code: 'P0001', message: 'Join the gym first.' }).message).toBe('Join the gym first.'));
  test('no signal', () => {
    expect(readable(new TypeError('Failed to fetch')).message).toBe('No signal. Nothing was lost, try again.');
    expect(readable({ code: '', message: 'TypeError: Load failed' }).message).toBe('No signal. Nothing was lost, try again.');
  });
  test('an expired sign-in', () => expect(readable({ code: 'PGRST301', message: 'JWT expired' }).message).toBe('You were signed out. Sign in and try again.'));
  test('signed out without noticing', () => expect(readable({ code: '42501', message: 'permission denied for function set_log' }).message).toBe('You were signed out. Sign in and try again.'));
  test('anything else never shows its insides', () => expect(readable({ code: '23505', message: 'duplicate key value violates "secret"' }).message).toBe('Something went wrong. Try again.'));
});
