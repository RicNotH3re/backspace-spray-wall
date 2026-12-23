import type { Role } from './types.ts';

export type Roles = Record<string, Role>;

const LIMIT = 'Two is the limit. Tap one to remove it.';

export function tapHold(roles: Roles, holdId: string, role: Role): { roles: Roles; note: string | null } {
  if (roles[holdId] === role) {
    const { [holdId]: _, ...rest } = roles;
    return { roles: rest, note: null };
  }
  if ((role === 'start' || role === 'top') && Object.values(roles).filter((r) => r === role).length >= 2) return { roles, note: LIMIT };
  return { roles: { ...roles, [holdId]: role }, note: null };
}

/** What to do next with this colour, given how many holds already have it. */
export function hintFor(role: Role, count: number): string {
  if (role === 'hand') return 'Tap the holds for hands and feet.';
  if (role === 'foot') return 'Tap holds that are for feet only.';
  if (count === 0) return `Tap one or two holds to ${role === 'start' ? 'start' : 'finish'} on.`;
  return count === 1 ? 'Match on this one, or tap a second for the other hand.' : 'One hand on each.';
}
