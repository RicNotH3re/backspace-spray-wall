import { simplify, type Box } from '../lib/geometry.ts';
import type { Point } from '../lib/types.ts';
import type { Tile } from './decode.ts';

const SIZE = 256;

export interface Mask {
  outline: Point[];
  /** Photo pixels covered. */
  area: number;
  /** The share of it that lies in a box, 0 to 1. */
  insideOf(b: Box): number;
}

/** Every cell joined to a starting cell. */
function patch(on: Uint8Array, start: number, seen: Uint8Array): number[] {
  const cells = [start];
  seen[start] = 1;
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i], x = c % SIZE;
    for (const [next, ok] of [[c - 1, x > 0], [c + 1, x < SIZE - 1], [c - SIZE, c >= SIZE], [c + SIZE, c < SIZE * (SIZE - 1)]] as const) {
      if (ok && on[next] && !seen[next]) { seen[next] = 1; cells.push(next); }
    }
  }
  return cells;
}

/** Walks the outside edge of a patch, keeping it on the right hand. Points are cell corners. */
function edge(filled: (x: number, y: number) => boolean, x0: number, y0: number): Point[] {
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
  // The cells ahead-left and ahead-right of a corner, for each heading.
  const left = [[0, -1], [0, 0], [-1, 0], [-1, -1]], right = [[0, 0], [-1, 0], [-1, -1], [0, -1]];
  const points: Point[] = [];
  let x = x0, y = y0, d = 0;
  do {
    points.push([x, y]);
    x += DX[d]; y += DY[d];
    if (filled(x + left[d][0], y + left[d][1])) d = (d + 3) % 4;
    else if (!filled(x + right[d][0], y + right[d][1])) d = (d + 1) % 4;
  } while (x !== x0 || y !== y0 || d !== 0);
  return points;
}

/** Rounds off the stair steps left by square cells. */
const smooth = (p: Point[]): Point[] => {
  const n = p.length, reach = n > 24 ? 2 : 1;
  return p.map((_, i) => {
    let x = 0, y = 0;
    for (let k = -reach; k <= reach; k++) { const q = p[(i + k + n) % n]; x += q[0]; y += q[1]; }
    return [x / (2 * reach + 1), y / (2 * reach + 1)];
  });
};

/** The outline of the biggest patch in one of the outliner's masks, or of the patch at a photo spot. */
export function readMask(logits: ArrayLike<number>, tile: Tile, at?: Point): Mask | null {
  const cell = 1024 / SIZE / tile.scale; // photo pixels across one cell
  const on = new Uint8Array(SIZE * SIZE);
  const wide = Math.min(SIZE, Math.ceil(tile.w / cell)), tall = Math.min(SIZE, Math.ceil(tile.h / cell));
  for (let y = 0; y < tall; y++) for (let x = 0; x < wide; x++) if (logits[y * SIZE + x] > 0) on[y * SIZE + x] = 1;
  const seen = new Uint8Array(SIZE * SIZE);
  let cells: number[] = [];
  if (at) {
    const x = Math.floor((at[0] - tile.x) / cell), y = Math.floor((at[1] - tile.y) / cell);
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE || !on[y * SIZE + x]) return null;
    cells = patch(on, y * SIZE + x, seen);
  } else {
    for (let i = 0; i < on.length; i++) if (on[i] && !seen[i]) { const p = patch(on, i, seen); if (p.length > cells.length) cells = p; }
  }
  if (cells.length < 4) return null;
  const mine = new Uint8Array(SIZE * SIZE);
  for (const c of cells) mine[c] = 1;
  const first = Math.min(...cells.map((c) => c)); // topmost, then leftmost
  const walk = edge((x, y) => x >= 0 && y >= 0 && x < SIZE && y < SIZE && mine[y * SIZE + x] === 1, first % SIZE, Math.floor(first / SIZE));
  const outline = simplify(smooth(walk), 0.35).map(([x, y]): Point => [Math.round(tile.x + x * cell), Math.round(tile.y + y * cell)]);
  return {
    outline,
    area: cells.length * cell * cell,
    insideOf: (b) => cells.filter((c) => { const x = tile.x + ((c % SIZE) + 0.5) * cell, y = tile.y + (Math.floor(c / SIZE) + 0.5) * cell; return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h; }).length / cells.length,
  };
}

/** Stands in for a hold that was found but could not be outlined. */
export const oval = ({ x, y, w, h }: Box, points = 20): Point[] =>
  Array.from({ length: points }, (_, i) => { const a = (i / points) * Math.PI * 2; return [Math.round(x + (w / 2) * (1 + Math.cos(a))), Math.round(y + (h / 2) * (1 + Math.sin(a)))]; });

const around = (p: Point[]) => p.reduce((sum, q, i) => { const n = p[(i + 1) % p.length]; return sum + Math.hypot(n[0] - q[0], n[1] - q[1]); }, 0);

/** The length of an outline against a string pulled tight around it. 1 is smooth and round, torn edges score high. */
export function roughness(p: Point[]): number {
  const sorted = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (points: Point[]) => {
    const out: Point[] = [];
    for (const q of points) {
      while (out.length > 1) {
        const [a, b] = out.slice(-2);
        if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(q);
    }
    return out.slice(0, -1);
  };
  return around(p) / around([...half(sorted), ...half(sorted.reverse())]);
}
