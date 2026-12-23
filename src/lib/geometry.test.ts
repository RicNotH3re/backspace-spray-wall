import { describe, expect, test } from 'vitest';
import { area, bounds, contains, frameFor, hitTest, pathOf, simplify } from './geometry.ts';
import type { Hold, Point } from './types.ts';

const box = (x: number, y: number, w: number, h: number): Point[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const hold = (id: string, outline: Point[]): Hold => ({ id, wallId: 'w', outline, area: area(outline), source: 'ai', createdBy: null });

test('area and inside', () => {
  expect(area(box(0, 0, 10, 20))).toBe(200);
  expect(area([...box(0, 0, 10, 20)].reverse())).toBe(200);
  expect(contains(box(0, 0, 10, 20), [5, 5])).toBe(true);
  expect(contains(box(0, 0, 10, 20), [15, 5])).toBe(false);
});

describe('tapping', () => {
  const big = hold('big', box(0, 0, 200, 200));
  const small = hold('small', box(80, 80, 20, 20));
  test('a small hold bolted on a big one wins', () => expect(hitTest([big, small], [90, 90], 14)?.id).toBe('small'));
  test('the bare part picks the big one', () => expect(hitTest([small, big], [20, 20], 14)?.id).toBe('big'));
  test('just outside still picks it', () => expect(hitTest([hold('a', box(0, 0, 20, 20))], [30, 10], 14)?.id).toBe('a'));
  test('measured to the edge, not to a corner', () => expect(hitTest([hold('rail', box(0, 0, 1000, 20))], [500, 30], 14)?.id).toBe('rail'));
  test('too far picks nothing', () => expect(hitTest([hold('a', box(0, 0, 20, 20))], [40, 10], 14)).toBeNull());
});

describe('framing a climb', () => {
  const wall = { width: 2000, height: 1600 };
  test('has the shape asked for, holds everything, stays on the wall', () => {
    const outlines = [box(900, 100, 50, 50), box(1100, 1400, 60, 60)];
    const f = frameFor(outlines, 390 / 560, 60, wall);
    expect(f.w / f.h).toBeCloseTo(390 / 560, 5);
    const b = bounds(outlines);
    expect(f.x).toBeLessThanOrEqual(b.x);
    expect(f.x + f.w).toBeGreaterThanOrEqual(b.x + b.w);
    expect(f.y).toBeGreaterThanOrEqual(0);
    expect(f.y + f.h).toBeLessThanOrEqual(1600.001);
  });
  test('moves in from the edge instead of showing past the wall', () => {
    const f = frameFor([box(5, 5, 50, 50)], 1, 100, wall);
    expect(f.x).toBe(0);
    expect(f.y).toBe(0);
  });
  test('with no holds shows the whole wall', () => {
    const f = frameFor([], 1, 60, wall);
    expect(f.w).toBeGreaterThanOrEqual(2000);
    expect(f.h).toBeGreaterThanOrEqual(1600);
  });
});

test('simplify keeps the corners of a square', () => {
  const pts: Point[] = [];
  for (let i = 0; i < 100; i++) pts.push([i, 0]);
  for (let i = 0; i < 100; i++) pts.push([100, i]);
  for (let i = 0; i < 100; i++) pts.push([100 - i, 100]);
  for (let i = 0; i < 100; i++) pts.push([0, 100 - i]);
  const s = simplify(pts, 1.5);
  expect(s).toHaveLength(4);
  expect(area(s)).toBe(10000);
});

test('path', () => expect(pathOf([[1, 2], [3, 4], [5, 6]])).toBe('M1 2L3 4L5 6Z'));
