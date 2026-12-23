import { shownGrade } from './climbing.ts';
import type { Climb, Log, Vote } from './types.ts';

export interface Filter {
  show: 'all' | 'unsent' | 'sent';
  from: number;
  to: number;
}

/** My drafts on top, then newest first. */
export function filterClimbs(data: { climbs: Climb[]; logs: Log[]; votes: Vote[] }, me: string | null, { show, from, to }: Filter): Climb[] {
  const sent = new Set(data.logs.filter((l) => l.climberId === me && l.sent).map((l) => l.climbId));
  return data.climbs
    .filter((c) => {
      const grade = shownGrade(c, data.votes);
      return grade >= from && grade <= to && (show === 'all' || sent.has(c.id) === (show === 'sent'));
    })
    .sort((a, b) => Number(b.status === 'draft') - Number(a.status === 'draft') || b.createdAt.localeCompare(a.createdAt));
}
