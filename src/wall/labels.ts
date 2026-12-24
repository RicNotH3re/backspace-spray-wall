import type { Box } from '../lib/geometry.ts';

/** A hold that gets a label. */
export interface Spot {
  box: Box;
  text: string;
}
/** Which side of the hold a label sits on: left/middle/right, then above/middle/below. */
export type Place = [-1 | 0 | 1, -1 | 0 | 1];

const PLACES: Place[] = [[0, -1], [0, 1], [1, 0], [-1, 0], [1, -1], [-1, -1], [1, 1], [-1, 1]];
// Screen pixels. The width is a little generous, so a label never turns out wider than planned.
const LETTER = 6.6, PADDING = 14, HEIGHT = 17;
export const GAP = 5;

/** Where a label lands on the wall when a wall pixel is `scale` screen pixels. */
export function labelBox({ box, text }: Spot, [dx, dy]: Place, scale: number): Box {
  const w = (text.length * LETTER + PADDING) / scale, h = HEIGHT / scale, gap = GAP / scale;
  const cx = box.x + box.w / 2 + dx * (box.w / 2 + gap + w / 2);
  const cy = box.y + box.h / 2 + dy * (box.h / 2 + gap + h / 2);
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

const shared = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** Picks a side for each label, so that none covers a hold of the climb or another label, or leaves the part of the wall in view. */
export function placeLabels(spots: Spot[], holds: Box[], view: Box, scale: number): Place[] {
  const taken: Box[] = [];
  return spots.map((spot) => {
    let best = PLACES[0], least = Infinity;
    for (const place of PLACES) {
      const b = labelBox(spot, place, scale);
      const inside = shared(b, view);
      const cost = [...holds, ...taken].reduce((sum, other) => sum + shared(b, other), 0) + 2 * (b.w * b.h - inside);
      if (cost < least - 1e-6) { least = cost; best = place; }
    }
    taken.push(labelBox(spot, best, scale));
    return best;
  });
}
