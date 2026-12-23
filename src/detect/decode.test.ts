import { expect, test } from 'vitest';
import { bestTile, decodeBoxes, planTiles } from './decode.ts';

/** Lays boxes out the way the model does: all centres x, all centres y, widths, heights, scores. */
const output = (boxes: number[][]) => Float32Array.from([0, 1, 2, 3, 4].flatMap((k) => boxes.map((b) => b[k])));

test('boxes come back in photo pixels, best first, without repeats or faint ones', () => {
  const boxes = [[200, 200, 100, 60, 0.6], [204, 202, 100, 60, 0.9], [1000, 1000, 40, 40, 0.5], [1500, 100, 40, 40, 0.1]];
  expect(decodeBoxes(output(boxes), 4, 2)).toEqual([
    { x: 77, y: 86, w: 50, h: 30, score: expect.closeTo(0.9, 5) },
    { x: 490, y: 490, w: 20, h: 20, score: 0.5 },
  ]);
});

test('a small hold on a big one is not a repeat', () => {
  expect(decodeBoxes(output([[200, 200, 200, 200, 0.9], [200, 200, 40, 40, 0.8]]), 2, 1)).toHaveLength(2);
});

test('tiles cover the whole photo, with a view of all of it last', () => {
  const tiles = planTiles(2304, 1728);
  for (const [x, y] of [[0, 0], [2303, 1727], [1000, 900]]) expect(tiles.slice(0, -1).some((t) => x >= t.x && x < t.x + t.w && y >= t.y && y < t.y + t.h)).toBe(true);
  expect(tiles.at(-1)).toEqual({ x: 0, y: 0, w: 2304, h: 1728, scale: 1024 / 2304 });
  expect(planTiles(900, 700)).toHaveLength(1);
});

test('a box goes to the tile that holds it best, or the whole view when none does', () => {
  const tiles = planTiles(2304, 1728);
  const small = tiles[bestTile(tiles, { x: 100, y: 100, w: 50, h: 50 })];
  expect(small.w).toBe(1024);
  expect(bestTile(tiles, { x: 100, y: 800, w: 1800, h: 40 })).toBe(tiles.length - 1);
});
