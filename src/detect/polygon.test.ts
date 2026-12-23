import { describe, expect, test } from 'vitest';
import { area, bounds, contains } from '../lib/geometry.ts';
import type { Point } from '../lib/types.ts';
import { oval, readMask, roughness } from './polygon.ts';

const SIZE = 256;
const tile = { x: 100, y: 200, w: 512, h: 512, scale: 2 }; // one mask cell is 2 photo pixels
const mask = (inside: (x: number, y: number) => boolean) => Float32Array.from({ length: SIZE * SIZE }, (_, i) => (inside(i % SIZE, Math.floor(i / SIZE)) ? 6 : -6));
const circle = (cx: number, cy: number, r: number) => (x: number, y: number) => Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r;

describe('reading an outline from a mask', () => {
  test('a circle comes back the right size, in the right place, without too many points', () => {
    const m = readMask(mask(circle(128, 100, 40)), tile)!;
    expect(area(m.outline)).toBeGreaterThan(Math.PI * 80 ** 2 * 0.97);
    expect(area(m.outline)).toBeLessThan(Math.PI * 80 ** 2 * 1.03);
    const b = bounds([m.outline]);
    expect(b.x + b.w / 2).toBeCloseTo(100 + 256, -0.5);
    expect(b.y + b.h / 2).toBeCloseTo(200 + 200, -0.5);
    expect(m.outline.length).toBeLessThan(60);
    expect(m.outline.every(([x, y]) => Number.isInteger(x) && Number.isInteger(y))).toBe(true);
  });
  test('two blobs keep the bigger', () => {
    const m = readMask(mask((x, y) => circle(60, 60, 30)(x, y) || circle(200, 200, 10)(x, y)), tile)!;
    expect(contains(m.outline, [100 + 120, 200 + 120])).toBe(true);
    expect(contains(m.outline, [100 + 400, 200 + 400])).toBe(false);
  });
  test('or the one at a given spot', () => {
    const m = readMask(mask((x, y) => circle(60, 60, 30)(x, y) || circle(200, 200, 10)(x, y)), tile, [100 + 400, 200 + 400])!;
    expect(contains(m.outline, [100 + 400, 200 + 400])).toBe(true);
  });
  test('a thin rail survives', () => {
    const m = readMask(mask((x, y) => x > 20 && x < 230 && y > 100 && y < 106), tile)!;
    const b = bounds([m.outline]);
    expect(b.w).toBeGreaterThan(400);
    expect(area(m.outline)).toBeGreaterThan(0.75 * b.w * b.h);
  });
  test('touching the edge of the view is fine, nothing at all is null', () => {
    expect(readMask(mask((x) => x < 40), tile)).not.toBeNull();
    expect(readMask(mask(() => false), tile)).toBeNull();
    expect(readMask(mask(circle(60, 60, 30)), tile, [100 + 400, 200 + 400])).toBeNull();
  });
  test('says how much of it is inside a box', () => {
    const m = readMask(mask(circle(128, 128, 40)), tile)!;
    expect(m.insideOf({ x: 100, y: 200, w: 512, h: 512 })).toBe(1);
    expect(m.insideOf({ x: 100, y: 200, w: 256, h: 512 })).toBeCloseTo(0.5, 1);
  });
});

test('roughness: round is 1, a crescent a little more, torn edges a lot more', () => {
  const ring = (r: (a: number) => number): Point[] => Array.from({ length: 60 }, (_, i) => { const a = (i / 60) * Math.PI * 2; return [r(a) * Math.cos(a), r(a) * Math.sin(a)]; });
  expect(roughness(ring(() => 50))).toBeCloseTo(1, 5);
  expect(roughness([[0, 0], [100, 0], [100, 40], [50, 15], [0, 40]])).toBeLessThan(1.15);
  expect(roughness(ring((a) => 50 + (Math.round(a * 9.55) % 2) * 12))).toBeGreaterThan(1.6);
});

test('an oval fills a box', () => {
  const p: Point[] = oval({ x: 10, y: 20, w: 100, h: 50 });
  expect(bounds([p])).toEqual({ x: 10, y: 20, w: 100, h: 50 });
  expect(area(p)).toBeGreaterThan(Math.PI * 50 * 25 * 0.93);
});
