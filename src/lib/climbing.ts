import type { Climb, ClimbHold, Log, Vote } from './types.ts';

export const MAX_NAME = 40;
export const MAX_GRADE = 17;

/** The climber's own calendar day, YYYY-MM-DD. */
export function today(now: Date = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** Most votes wins. The setter's grade is one vote and wins a tie. */
export function shownGrade(climb: Pick<Climb, 'id' | 'grade' | 'setterId'>, votes: Vote[]): number {
  const count = new Map<number, number>([[climb.grade, 1]]);
  for (const v of votes) {
    if (v.climbId !== climb.id || v.grade === null || v.climberId === climb.setterId) continue;
    count.set(v.grade, (count.get(v.grade) ?? 0) + 1);
  }
  const most = Math.max(...count.values());
  const tied = [...count].filter(([, n]) => n === most).map(([grade]) => grade);
  const away = (g: number) => Math.abs(g - climb.grade);
  return tied.sort((a, b) => away(a) - away(b) || a - b)[0];
}

/** How many different climbers have sent it. */
export function sendCount(climbId: string, logs: Log[]): number {
  return new Set(logs.filter((l) => l.climbId === climbId && l.sent).map((l) => l.climberId)).size;
}

export function averageStars(climbId: string, votes: Vote[]): number | null {
  const stars = votes.flatMap((v) => (v.climbId === climbId && v.stars !== null ? [v.stars] : []));
  return stars.length ? stars.reduce((a, b) => a + b, 0) / stars.length : null;
}

/** Sent in one try, with nothing logged on it before. */
export function isFlash(log: Log, climberLogs: Log[]): boolean {
  if (!log.sent || log.tries !== 1) return false;
  return !climberLogs.some((l) => l.climbId === log.climbId && l.climberId === log.climberId && l.day < log.day);
}

/** Why this climb can't go up yet, or null when it can. */
export function checkClimb(holds: ClimbHold[]): string | null {
  const count = (role: ClimbHold['role']) => holds.filter((h) => h.role === role).length;
  if (count('start') === 0) return 'Pick a start hold first.';
  if (count('top') === 0) return 'Pick a top hold first.';
  if (count('start') > 2) return 'Two start holds at most.';
  if (count('top') > 2) return 'Two top holds at most.';
  return null;
}

/** Tidies spaces and cuts to the limit without splitting an emoji. */
export function cleanName(raw: string): string {
  const name = raw.replace(/\s+/gu, ' ').trim();
  let out = '';
  let length = 0;
  for (const { segment } of new Intl.Segmenter().segment(name)) {
    length += [...segment].length;
    if (length > MAX_NAME) break;
    out += segment;
  }
  return out.trim();
}

export interface Stats {
  sends: number;
  flashes: number;
  hardest: number | null;
  /** Climbs sent at V0, V1 and so on, up to the hardest. */
  byGrade: number[];
}

export function climberStats(climberId: string, climbs: Climb[], logs: Log[], votes: Vote[]): Stats {
  const mine = logs.filter((l) => l.climberId === climberId);
  const sentIds = new Set(mine.filter((l) => l.sent).map((l) => l.climbId));
  const grades = climbs.filter((c) => sentIds.has(c.id)).map((c) => shownGrade(c, votes));
  const hardest = grades.length ? Math.max(...grades) : null;
  const byGrade = Array.from({ length: hardest === null ? 0 : hardest + 1 }, (_, g) => grades.filter((x) => x === g).length);
  return { sends: grades.length, flashes: mine.filter((l) => isFlash(l, mine)).length, hardest, byGrade };
}
