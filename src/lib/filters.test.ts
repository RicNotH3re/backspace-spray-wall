import { expect, test } from 'vitest';
import { filterClimbs } from './filters.ts';
import type { Climb, Log, Vote } from './types.ts';

const climb = (id: string, grade: number, at: string, over: Partial<Climb> = {}): Climb => ({ id, wallId: 'w', setterId: 's', name: id, grade, feet: 'follow', note: '', status: 'up', createdAt: at, holds: [], ...over });
const climbs = [climb('old', 2, '2026-01-01'), climb('new', 5, '2026-03-01'), climb('mine', 3, '2026-02-01', { status: 'draft', setterId: 'me' })];
const logs: Log[] = [{ id: '1', climbId: 'old', climberId: 'me', day: '2026-03-02', tries: 1, sent: true }, { id: '2', climbId: 'new', climberId: 'me', day: '2026-03-02', tries: 4, sent: false }];
const votes: Vote[] = ['a', 'b'].map((climberId) => ({ climbId: 'new', climberId, grade: 6, stars: null }));
const ids = (show: 'all' | 'sent' | 'unsent', from = 0, to = 17, me: string | null = 'me', sort: 'new' | 'easy' | 'hard' = 'new') => filterClimbs({ climbs, logs, votes }, me, { show, from, to, sort }).map((c) => c.id);

test('drafts on top, then newest first', () => expect(ids('all')).toEqual(['mine', 'new', 'old']));
test('sent and not sent', () => { expect(ids('sent')).toEqual(['old']); expect(ids('unsent')).toEqual(['mine', 'new']); });
test('uses the shown grade, not the setter’s', () => { expect(ids('all', 6, 6)).toEqual(['new']); expect(ids('all', 5, 5)).toEqual([]); });
test('a visitor has sent nothing', () => expect(ids('sent', 0, 17, null)).toEqual([]));
test('by grade, easiest or hardest first, with the newest first among equals', () => {
  const some = [climb('v5', 5, '2026-01-01'), climb('v2 old', 2, '2026-01-01'), climb('v8', 8, '2026-02-01'), climb('v2 new', 2, '2026-04-01'), climb('mine', 6, '2026-01-01', { status: 'draft', setterId: 'me' })];
  const order = (sort: 'easy' | 'hard') => filterClimbs({ climbs: some, logs: [], votes: [] }, 'me', { show: 'all', from: 0, to: 17, sort }).map((c) => c.id);
  expect(order('easy')).toEqual(['mine', 'v2 new', 'v2 old', 'v5', 'v8']);
  expect(order('hard')).toEqual(['mine', 'v8', 'v5', 'v2 new', 'v2 old']);
});
test('sorts by the grade people see, not the setter’s', () => {
  const some = [climb('new', 5, '2025-12-01'), climb('six', 6, '2026-01-01'), climb('five', 5, '2026-02-01')];
  expect(filterClimbs({ climbs: some, logs: [], votes: ['a', 'b', 'c'].map((climberId) => ({ climbId: 'new', climberId, grade: 8, stars: null })) }, null, { show: 'all', from: 0, to: 17, sort: 'hard' })[0].id).toBe('new');
});
