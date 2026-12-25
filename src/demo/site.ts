import schema from '../../supabase/migrations/001_schema.sql?raw';
import openJoining from '../../supabase/migrations/003_open_joining.sql?raw';
import { Api, ApiError } from '../data/api.ts';
import { openDemo, type Demo } from '../data/demo.ts';
import { today } from '../lib/climbing.ts';
import { bounds } from '../lib/geometry.ts';
import type { ClimbHold, Point, Role } from '../lib/types.ts';

// A made-up wall and made-up people, for trying the site and for the phone tests.

const W = 900, H = 1100;
const blob = (cx: number, cy: number, r: number, sides: number): Point[] =>
  Array.from({ length: sides }, (_, i) => { const a = (i / sides) * Math.PI * 2; const q = r * (0.86 + 0.14 * Math.cos(a * 3)); return [Math.round(cx + q * Math.cos(a)), Math.round(cy + q * Math.sin(a))]; });
const HOLDS: Point[][] = [
  ...Array.from({ length: 11 }, (_, i) => blob(130 + (i % 4) * 200, 960 - Math.floor(i / 4) * 230, i % 4 === 3 ? 30 : 42, 18)),
  [[520, 120], [800, 120], [800, 360], [520, 360]],
  blob(700, 260, 24, 14),
];
const BARE: Point = [200, 240];
const COLOURS = ['#f2e200', '#e0384a', '#5b3b7a', '#d9c8a8', '#2f7bd0'];

async function picture(scale: number): Promise<Blob> {
  const c = new OffscreenCanvas(W * scale, H * scale);
  const x = c.getContext('2d')!;
  x.scale(scale, scale);
  x.fillStyle = '#4a3a2e'; x.fillRect(0, 0, W, H);
  HOLDS.forEach((p, i) => { x.fillStyle = i === 11 ? '#6d7479' : COLOURS[i % COLOURS.length]; x.beginPath(); p.forEach(([a, b]) => x.lineTo(a, b)); x.fill(); });
  // A hold nobody has outlined.
  x.fillStyle = '#e0384a'; x.beginPath(); x.arc(...BARE, 30, 0, 7); x.fill();
  return c.convertToBlob({ type: 'image/jpeg', quality: 0.85 });
}

export async function openSiteDemo(): Promise<Demo> {
  const demo = await openDemo(schema + openJoining, 'owner@example.com', () => 'new@example.com');
  const api = new Api(demo);
  const [photo, thumb] = await Promise.all([picture(1), picture(0.4)]);
  const as = async (who: string) => { await demo.signInAs(`${who}@example.com`); };
  const people: [string, string, string][] = [['owner', 'Sam', 'lurker'], ['jas', 'jas', 'frog'], ['wei', 'wei', 'star']];
  for (const [who, name, doodle] of people) { await as(who); await api.join(name, doodle); }

  let ids: string[] = [];
  const newWall = async () => {
    await as('owner');
    const wall = await api.createWall(photo, thumb, W, H);
    ids = HOLDS.map(() => crypto.randomUUID());
    await api.saveHolds(wall, HOLDS.map((outline, i) => ({ id: ids[i], outline, source: 'ai' })), []);
    await api.publishWall(wall);
    return wall;
  };
  const set = async (who: string, wallId: string, name: string, grade: number, holds: [number, Role][]) => {
    await as(who);
    const id = crypto.randomUUID();
    await api.saveClimb({ id, wallId, name, grade, feet: 'follow', note: '', publish: true, holds: holds.map(([i, role]): ClimbHold => ({ holdId: ids[i], role })) });
    return id;
  };
  const send = async (who: string, climb: string, tries: number, grade: number) => { await as(who); await api.setLog(climb, today(), tries, true); await api.setVote(climb, grade, 4); };

  const old = await newWall();
  await send('wei', await set('jas', old, 'Old Faithful', 2, [[0, 'start'], [5, 'hand'], [9, 'top']]), 1, 2);
  const live = await newWall();
  await set('jas', live, 'Supercalifragilisticexpialidocious crimp', 2, [[1, 'start'], [6, 'hand'], [10, 'top']]);
  await set('jas', live, '🔥 La Montée 🧗‍♀️', 7, [[2, 'start'], [12, 'top']]);
  const rail = await set('jas', live, 'Rail Fail', 3, [[0, 'start'], [1, 'start'], [6, 'hand'], [4, 'foot'], [9, 'top'], [10, 'top']]);
  await send('wei', rail, 2, 4);
  await send('owner', rail, 3, 4);
  await set('owner', live, 'Slow Burn 2.0', 0, [[3, 'start'], [6, 'hand'], [5, 'hand'], [2, 'foot'], [8, 'top']]);

  const who = (window as { demoWho?: string }).demoWho ?? new URLSearchParams(location.search).get('as');
  if (who) await as(who);
  else await demo.signOut();
  addHelpers(demo, api, live, () => ids);
  return demo;
}

/** What the phone tests use to find holds on screen and to look past the page. */
function addHelpers(demo: Demo, api: Api, live: string, ids: () => string[]) {
  const onScreen = ([x, y]: Point): Point => {
    const r = document.querySelector('.wall-inner')!.getBoundingClientRect();
    return [r.left + (x / W) * r.width, r.top + (y / H) * r.height];
  };
  const picks = () => Object.keys(JSON.parse(localStorage.getItem(`setting:${live}`) ?? '{"roles":{}}').roles);
  const rpc = demo.rpc;
  const ask: Record<string, (...args: any[]) => unknown> = {
    offline: (off: boolean) => { demo.rpc = off ? async () => { throw new TypeError('Failed to fetch'); } : rpc; },
    signInAs: (name: string) => demo.signInAs(`${name}@example.com`),
    /** Answers as slowly as a phone at the gym. */
    slow: (ms: number) => { demo.rpc = async (what, args) => { await new Promise((done) => setTimeout(done, ms)); return rpc(what, args); }; },
    /** Makes one database function lose signal after it has worked a few times. */
    failAfter: (name: string, times: number) => { let left = times; demo.rpc = async (what, args) => { if (what === name && left-- <= 0) throw new TypeError('Failed to fetch'); return rpc(what, args); }; },
    bareSpot: (second = false) => onScreen(second ? [330, 330] : BARE),
    picked: () => picks().map((id) => ids().indexOf(id)).sort((a, b) => a - b),
    drawnHolds: async () => (await api.loadWall(live))!.holds.filter((h) => h.source === 'drawn').length,
    logs: async (climb: string) => { const d = (await api.loadWall(live))!; const id = d.climbs.find((c) => c.name === climb)?.id; return d.logs.filter((l) => l.climbId === id).map((l) => ({ who: d.profiles.find((p) => p.id === l.climberId)?.name, tries: l.tries, sent: l.sent })); },
    votes: async (climb: string) => { const d = (await api.loadWall(live))!; const id = d.climbs.find((c) => c.name === climb)?.id; return d.votes.filter((v) => v.climbId === id).map((v) => ({ who: d.profiles.find((p) => p.id === v.climberId)?.name, grade: v.grade, stars: v.stars })); },
    climb: async (name: string) => {
      const d = (await api.loadWall(live))!;
      const all = d.climbs.filter((c) => c.name === name);
      const roles: Record<string, number> = {};
      for (const h of all[0].holds) roles[h.role] = (roles[h.role] ?? 0) + 1;
      return { count: all.length, setter: d.profiles.find((p) => p.id === all[0].setterId)?.name, feet: all[0].feet, note: all[0].note, roles };
    },
  };
  let broken = false;
  ask.finderBroken = () => { broken = true; };
  if (!new URLSearchParams(location.search).has('realfinder')) {
    (window as any).demoDetector = (photo: ImageBitmap) => {
      if (broken) throw new ApiError('The hold finder could not run here. Try a computer, or draw the holds by hand.');
      const fit = (p: Point[]): Point[] => p.map(([x, y]) => [Math.round((x / W) * photo.width), Math.round((y / H) * photo.height)]);
      return { find: async (progress: (a: number, b: number) => void) => { progress(1, 2); return HOLDS.map(fit); }, outlineAt: async ([x, y]: Point) => blob(x, y, 14, 12), close() {} };
    };
  }
  (window as any).demo = {
    ask: (what: string, ...args: unknown[]) => ask[what](...args),
    holdOnScreen: (i: number) => { if (i === 11) return onScreen([560, 160]); const b = bounds([HOLDS[i]]); return onScreen([b.x + b.w / 2, b.y + b.h / 2]); },
  };
}
