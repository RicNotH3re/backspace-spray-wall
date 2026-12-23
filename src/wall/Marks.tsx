import { useId, useMemo } from 'react';
import { pathOf } from '../lib/geometry.ts';
import type { Hold, Point, Role, Wall } from '../lib/types.ts';

const ROLES: Role[] = ['hand', 'foot', 'start', 'top'];

interface Props {
  wall: Wall;
  src: string;
  holds: Hold[];
  roles: Record<string, Role>;
  showAll?: boolean;
  drawing?: Point[];
}

/** The photo, dimmed, with the chosen holds bright and ringed. Drawn in photo pixels. */
export function Marks({ wall, src, holds, roles, showAll, drawing }: Props) {
  const clip = `clip${useId().replace(/\W/g, '')}`;
  const size = { width: wall.width, height: wall.height };
  const others = useMemo(() => (showAll ? holds.map((h) => pathOf(h.outline)).join('') : ''), [showAll, holds]);
  const paths = useMemo(() => {
    const out: Record<Role, string> = { start: '', hand: '', foot: '', top: '' };
    for (const h of holds) if (roles[h.id]) out[roles[h.id]] += pathOf(h.outline);
    return out;
  }, [holds, roles]);
  const chosen = ROLES.map((r) => paths[r]).join('');
  return (
    <>
      <image href={src} {...size} preserveAspectRatio="none" />
      <rect {...size} className="dim" />
      {showAll && <path d={others} className="outline" />}
      <clipPath id={clip}><path d={chosen || 'M0 0Z'} /></clipPath>
      <image href={src} {...size} preserveAspectRatio="none" clipPath={`url(#${clip})`} />
      <path d={chosen} className="edge" />
      {ROLES.map((r) => <path key={r} d={paths[r]} className={`ring ring-${r}`} />)}
      {drawing && drawing.length > 1 && <polyline points={drawing.join(' ')} className="drawing" />}
    </>
  );
}
