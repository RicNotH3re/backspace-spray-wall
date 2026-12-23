import type { Box } from '../lib/geometry.ts';

export interface BoxScore extends Box {
  score: number;
}

/** Shared area over total area, 0 to 1. */
export const overlap = (a: Box, b: Box) => {
  const w = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const h = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return (w * h) / (a.w * a.h + b.w * b.h - w * h);
};

/** Reads the detector's `[1, 5, n]` output. `scale` is model pixels per photo pixel. */
export function decodeBoxes(data: ArrayLike<number>, n: number, scale: number, minScore = 0.25, repeat = 0.5): BoxScore[] {
  const found: BoxScore[] = [];
  for (let i = 0; i < n; i++) {
    const score = data[4 * n + i];
    if (score < minScore) continue;
    const w = data[2 * n + i] / scale, h = data[3 * n + i] / scale;
    found.push({ x: data[i] / scale - w / 2, y: data[n + i] / scale - h / 2, w, h, score });
  }
  found.sort((a, b) => b.score - a.score);
  const kept: BoxScore[] = [];
  for (const b of found) if (kept.every((k) => overlap(k, b) < repeat)) kept.push(b);
  return kept;
}

/** A crop of the photo, and how much it grows to fill the outliner's 1024 pixel view. */
export interface Tile extends Box {
  scale: number;
}
export const VIEW = 1024;
const OVERLAP = 300;

/** Close-ups that cover the photo, then the whole photo. Holds are small, so close-ups give better edges. */
export function planTiles(width: number, height: number): Tile[] {
  const whole: Tile = { x: 0, y: 0, w: width, h: height, scale: VIEW / Math.max(width, height) };
  if (whole.scale >= 1) return [whole];
  const starts = (size: number) => {
    if (size <= VIEW) return [0];
    const count = Math.ceil((size - OVERLAP) / (VIEW - OVERLAP));
    return Array.from({ length: count }, (_, i) => Math.min(i * (VIEW - OVERLAP), size - VIEW));
  };
  const near = starts(height).flatMap((y) => starts(width).map((x) => ({ x, y, w: Math.min(VIEW, width), h: Math.min(VIEW, height), scale: 1 })));
  return [...near, whole];
}

/** The close-up with the most room around the box, or the whole view when it fits in none. */
export function bestTile(tiles: Tile[], b: Box): number {
  let best = tiles.length - 1, most = 0;
  tiles.slice(0, -1).forEach((t, i) => {
    const room = Math.min(b.x - t.x, b.y - t.y, t.x + t.w - b.x - b.w, t.y + t.h - b.y - b.h);
    if (room > most) { most = room; best = i; }
  });
  return best;
}
