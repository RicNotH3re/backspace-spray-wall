import type { Hold, Point } from './types.ts';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function area(p: Point[]): number {
  let sum = 0;
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i];
    const [x2, y2] = p[(i + 1) % p.length];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) / 2;
}

export function contains(p: Point[], [x, y]: Point): boolean {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i];
    const [xj, yj] = p[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function bounds(outlines: Point[][]): Box {
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const p of outlines) {
    for (const [x, y] of p) {
      x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y);
    }
  }
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

export const pathOf = (p: Point[]): string => (p.length ? `M${p.map(([x, y]) => `${x} ${y}`).join('L')}Z` : '');

function toSegment([x, y]: Point, [ax, ay]: Point, [bx, by]: Point): number {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}

const distance = (p: Point[], at: Point) => Math.min(...p.map((a, i) => toSegment(at, a, p[(i + 1) % p.length])));

/** The hold under a tap: the smallest one there, else the nearest within reach. */
export function hitTest(holds: Hold[], at: Point, tolerance: number): Hold | null {
  const under = holds.filter((h) => contains(h.outline, at)).sort((a, b) => a.area - b.area)[0];
  if (under) return under;
  let best: Hold | null = null;
  let nearest = tolerance;
  for (const h of holds) {
    const d = distance(h.outline, at);
    if (d <= nearest) { nearest = d; best = h; }
  }
  return best;
}

/** The part of the photo to show so every outline fits, in the shape asked for. */
export function frameFor(outlines: Point[][], aspect: number, pad: number, wall: { width: number; height: number }): Box {
  const b = outlines.length ? bounds(outlines) : { x: 0, y: 0, w: wall.width, h: wall.height };
  const margin = outlines.length ? pad : 0;
  let w = b.w + 2 * margin;
  let h = b.h + 2 * margin;
  if (w / h < aspect) w = h * aspect;
  else h = w / aspect;
  const slide = (start: number, size: number, limit: number) => (size >= limit ? (limit - size) / 2 : Math.max(0, Math.min(limit - size, start)));
  return { x: slide(b.x + b.w / 2 - w / 2, w, wall.width), y: slide(b.y + b.h / 2 - h / 2, h, wall.height), w, h };
}

/** Drops points that sit within the tolerance of a straight line (Douglas-Peucker). */
function thin(line: Point[], tolerance: number): Point[] {
  const from = line[0], to = line[line.length - 1];
  let worst = tolerance, at = -1;
  for (let i = 1; i < line.length - 1; i++) {
    const d = toSegment(line[i], from, to);
    if (d > worst) { worst = d; at = i; }
  }
  return at < 0 ? [from, to] : [...thin(line.slice(0, at + 1), tolerance).slice(0, -1), ...thin(line.slice(at), tolerance)];
}

/** Fewer points, same shape, for a closed outline. */
export function simplify(p: Point[], tolerance: number): Point[] {
  if (p.length < 4) return p;
  const farthest = (from: Point) => {
    const d = p.map(([x, y]) => Math.hypot(x - from[0], y - from[1]));
    return d.indexOf(Math.max(...d));
  };
  // Two far-apart corners split the loop into two lines.
  const b = bounds([p]);
  const start = farthest([b.x + b.w / 2, b.y + b.h / 2]);
  const loop = [...p.slice(start), ...p.slice(0, start)];
  const half = loop.reduce((best, q, i) => (Math.hypot(q[0] - loop[0][0], q[1] - loop[0][1]) > Math.hypot(loop[best][0] - loop[0][0], loop[best][1] - loop[0][1]) ? i : best), 0);
  return [...thin(loop.slice(0, half + 1), tolerance).slice(0, -1), ...thin([...loop.slice(half), loop[0]], tolerance).slice(0, -1)];
}
