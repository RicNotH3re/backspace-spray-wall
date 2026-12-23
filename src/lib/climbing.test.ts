import { describe, expect, test } from 'vitest';
import { averageStars, checkClimb, cleanName, climberStats, isFlash, sendCount, shownGrade, today } from './climbing.ts';
import type { Climb, ClimbHold, Log, Role, Vote } from './types.ts';

const climb = (over: Partial<Climb> = {}): Climb => ({
  id: 'c1', wallId: 'w1', setterId: 'setter', name: 'Rails', grade: 4, feet: 'follow', note: '', status: 'up', createdAt: '2026-12-23T10:00:00Z', holds: [], ...over,
});
const votes = (...grades: number[]): Vote[] => grades.map((grade, i) => ({ climbId: 'c1', climberId: `p${i}`, grade, stars: null }));
const log = (over: Partial<Log> = {}): Log => ({ id: Math.random().toString(), climbId: 'c1', climberId: 'me', day: '2026-12-23', tries: 1, sent: true, ...over });
const holds = (...roles: Role[]): ClimbHold[] => roles.map((role, i) => ({ holdId: `h${i}`, role }));

describe('shown grade', () => {
  test('is the setter’s until someone votes', () => expect(shownGrade(climb(), [])).toBe(4));
  test('is the grade with the most votes', () => expect(shownGrade(climb(), votes(5, 5))).toBe(5));
  test('stays with the setter on a tie', () => expect(shownGrade(climb(), votes(5))).toBe(4));
  test('on a tie without the setter’s grade, picks the nearest to it, then the lower', () => {
    expect(shownGrade(climb(), votes(6, 6, 3, 3))).toBe(3);
    expect(shownGrade(climb(), votes(6, 6, 2, 2))).toBe(2);
  });
  test('does not count the setter twice', () => {
    expect(shownGrade(climb(), [{ climbId: 'c1', climberId: 'setter', grade: 9, stars: null }, ...votes(4)])).toBe(4);
  });
  test('ignores votes on other climbs and votes with stars only', () => {
    expect(shownGrade(climb(), [{ climbId: 'c2', climberId: 'a', grade: 9, stars: 1 }, { climbId: 'c1', climberId: 'b', grade: null, stars: 5 }])).toBe(4);
  });
});

test('one climber sending on two days counts as one send', () => {
  expect(sendCount('c1', [log(), log({ day: '2026-12-24' }), log({ climberId: 'you' }), log({ climberId: 'no', sent: false }), log({ climbId: 'c2' })])).toBe(2);
});

test('average stars, or nothing when nobody has rated', () => {
  expect(averageStars('c1', [{ climbId: 'c1', climberId: 'a', grade: null, stars: 5 }, { climbId: 'c1', climberId: 'b', grade: 4, stars: 4 }])).toBe(4.5);
  expect(averageStars('c1', votes(4))).toBeNull();
});

describe('flash', () => {
  test('is a first-ever log, sent in one try', () => { const l = log(); expect(isFlash(l, [l])).toBe(true); });
  test('is not a send in two tries', () => { const l = log({ tries: 2 }); expect(isFlash(l, [l])).toBe(false); });
  test('is not a send after an earlier day of trying', () => {
    const l = log();
    expect(isFlash(l, [log({ day: '2026-12-20', sent: false, tries: 3 }), l])).toBe(false);
  });
  test('is not changed by logs on other climbs', () => { const l = log(); expect(isFlash(l, [log({ climbId: 'c2', day: '2026-12-01' }), l])).toBe(true); });
});

test('today is the climber’s own day, not UTC', () => {
  expect(process.env.TZ).toBe('Asia/Kuala_Lumpur');
  expect(today(new Date(2026, 11, 23, 23, 50))).toBe('2026-12-23');
  expect(today(new Date(2026, 11, 24, 0, 10))).toBe('2026-12-24');
});

describe('what a climb needs before it goes up', () => {
  test('a start', () => expect(checkClimb(holds('hand', 'top'))).toBe('Pick a start hold first.'));
  test('a top', () => expect(checkClimb(holds('start', 'hand'))).toBe('Pick a top hold first.'));
  test('no more than two starts', () => expect(checkClimb(holds('start', 'start', 'start', 'top'))).toBe('Two start holds at most.'));
  test('no more than two tops', () => expect(checkClimb(holds('start', 'top', 'top', 'top'))).toBe('Two top holds at most.'));
  test('one or two of each is fine', () => {
    expect(checkClimb(holds('start', 'top'))).toBeNull();
    expect(checkClimb(holds('start', 'start', 'hand', 'foot', 'top', 'top'))).toBeNull();
  });
});

describe('names', () => {
  test('lose extra spaces', () => expect(cleanName('  Slow   Burn 2.0 ')).toBe('Slow Burn 2.0'));
  test('are cut to 40 characters', () => expect(cleanName('a'.repeat(60))).toHaveLength(40));
  test('are never cut through an emoji', () => {
    const cut = cleanName('a'.repeat(39) + '🧗‍♀️🔥');
    expect(cut.isWellFormed()).toBe(true);
    expect([...cut].length).toBeLessThanOrEqual(40);
    expect(cut).toBe('a'.repeat(39));
  });
});

test('a climber’s numbers', () => {
  const climbs = [climb(), climb({ id: 'c2', grade: 6 }), climb({ id: 'c3', grade: 6 })];
  const logs = [log(), log({ day: '2026-12-24' }), log({ climbId: 'c2', tries: 4 }), log({ climbId: 'c3', sent: false }), log({ climbId: 'c3', climberId: 'you' })];
  const stats = climberStats('me', climbs, logs, []);
  expect(stats).toMatchObject({ sends: 2, flashes: 1, hardest: 6 });
  expect(stats.byGrade).toEqual([0, 0, 0, 0, 1, 0, 1]);
  expect(climberStats('nobody', climbs, logs, [])).toEqual({ sends: 0, flashes: 0, hardest: null, byGrade: [] });
});
