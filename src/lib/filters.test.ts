import { expect, test } from 'vitest';
import { filterClimbs } from './filters.ts';
import type { Climb, Log, Vote } from './types.ts';

const climb = (id: string, grade: number, at: string, over: Partial<Climb> = {}): Climb => ({ id, wallId: 'w', setterId: 's', name: id, grade, feet: 'follow', note: '', status: 'up', createdAt: at, holds: [], ...over });
const climbs = [climb('old', 2, '2026-01-01'), climb('new', 5, '2026-03-01'), climb('mine', 3, '2026-02-01', { status: 'draft', setterId: 'me' })];
const logs: Log[] = [{ id: '1', climbId: 'old', climberId: 'me', day: '2026-03-02', tries: 1, sent: true }, { id: '2', climbId: 'new', climberId: 'me', day: '2026-03-02', tries: 4, sent: false }];
const votes: Vote[] = ['a', 'b'].map((climberId) => ({ climbId: 'new', climberId, grade: 6, stars: null }));
const ids = (show: 'all' | 'sent' | 'unsent', from = 0, to = 17, me: string | null = 'me') => filterClimbs({ climbs, logs, votes }, me, { show, from, to }).map((c) => c.id);

test('drafts on top, then newest first', () => expect(ids('all')).toEqual(['mine', 'new', 'old']));
test('sent and not sent', () => { expect(ids('sent')).toEqual(['old']); expect(ids('unsent')).toEqual(['mine', 'new']); });
test('uses the shown grade, not the setter’s', () => { expect(ids('all', 6, 6)).toEqual(['new']); expect(ids('all', 5, 5)).toEqual([]); });
test('a visitor has sent nothing', () => expect(ids('sent', 0, 17, null)).toEqual([]));
