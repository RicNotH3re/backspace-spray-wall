import { shownGrade } from './climbing.ts';
import type { Climb, Log, Vote } from './types.ts';

export interface Filter {
  show: 'all' | 'unsent' | 'sent';
  from: number;
  to: number;
  sort: 'new' | 'easy' | 'hard';
}

/** My drafts on top, then newest first, or by grade with the newest first among equals. */
export function filterClimbs(data: { climbs: Climb[]; logs: Log[]; votes: Vote[] }, me: string | null, { show, from, to, sort }: Filter): Climb[] {
  const sent = new Set(data.logs.filter((l) => l.climberId === me && l.sent).map((l) => l.climbId));
  return data.climbs
    .filter((c) => {
      const grade = shownGrade(c, data.votes);
      return grade >= from && grade <= to && (show === 'all' || sent.has(c.id) === (show === 'sent'));
    })
    .sort((a, b) => Number(b.status === 'draft') - Number(a.status === 'draft')
      || (sort === 'new' ? 0 : (shownGrade(a, data.votes) - shownGrade(b, data.votes)) * (sort === 'easy' ? 1 : -1))
      || b.createdAt.localeCompare(a.createdAt));
}
