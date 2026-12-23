import { useMemo } from 'react';
import { frameFor } from '../lib/geometry.ts';
import type { Climb, Hold, Role, Wall } from '../lib/types.ts';
import { Marks } from './Marks.tsx';

export const rolesOf = (climb: Pick<Climb, 'holds'>): Record<string, Role> => Object.fromEntries(climb.holds.map((h) => [h.holdId, h.role]));

export function climbFrame(wall: Wall, holds: Hold[], climb: Pick<Climb, 'holds'>, aspect: number) {
  const used = new Set(climb.holds.map((h) => h.holdId));
  return frameFor(holds.filter((h) => used.has(h.id)).map((h) => h.outline), aspect, Math.max(wall.width, wall.height) * 0.04, wall);
}

/** A small still picture of a climb, for lists. */
export function ClimbPicture({ wall, holds, climb, width, height }: { wall: Wall; holds: Hold[]; climb: Climb; width: number; height: number }) {
  const { mine, roles, frame } = useMemo(() => {
    const roles = rolesOf(climb);
    return { roles, mine: holds.filter((h) => roles[h.id]), frame: climbFrame(wall, holds, climb, width / height) };
  }, [wall, holds, climb, width, height]);
  return (
    <svg className="picture" width={width} height={height} viewBox={`${frame.x} ${frame.y} ${frame.w} ${frame.h}`} style={{ '--k': (frame.w / width) * 0.75 } as React.CSSProperties} aria-hidden="true">
      <Marks wall={wall} src={wall.thumbUrl} holds={mine} roles={roles} />
    </svg>
  );
}
