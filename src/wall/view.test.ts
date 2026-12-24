import { expect, test } from 'vitest';
import { clampView, coverView, fitView, toWall, zoomAt } from './view.ts';

const wall = { width: 2000, height: 1500 };
const screen = { width: 400, height: 500 };

test('the pinched spot stays under the fingers', () => {
  const v = fitView({ x: 100, y: 100, w: 800, h: 1000 }, screen);
  const before = toWall(v, [120, 300]);
  const after = toWall(zoomAt(v, 2.5, [120, 300]), [120, 300]);
  expect(after[0]).toBeCloseTo(before[0], 6);
  expect(after[1]).toBeCloseTo(before[1], 6);
});

test('fits a frame in the middle of the screen', () => {
  const v = fitView({ x: 100, y: 200, w: 800, h: 500 }, screen);
  expect(toWall(v, [200, 250])).toEqual([500, 450]);
  expect(v.scale).toBe(0.5);
});

test('leaves room at the top for buttons and at the bottom for the panel', () => {
  const v = fitView({ x: 0, y: 0, w: 1000, h: 1000 }, screen, { top: 60, bottom: 20 });
  expect(toWall(v, [200, 60 + 210])).toEqual([500, 500]);
  expect(v.scale).toBe(0.4);
  const tall = fitView({ x: 0, y: 0, w: 100, h: 1050 }, screen, { top: 60, bottom: 20 });
  expect(toWall(tall, [200, 60])[1]).toBeCloseTo(0, 6);
  expect(toWall(tall, [200, 480])[1]).toBeCloseTo(1050, 6);
});

test('keeps the room it was given, even when the whole wall nearly fills the screen', () => {
  const wide = { width: 1000, height: 1000 };
  const v = fitView({ x: 300, y: 0, w: 400, h: 1000 }, { width: 900, height: 700 }, { top: 60, bottom: 26 });
  expect(clampView(v, wide, { width: 900, height: 700 }, { top: 60, bottom: 26 })).toEqual(v);
});

test('can’t be dragged off the screen, or zoomed out to a speck', () => {
  const far = clampView({ x: 9000, y: -9000, scale: 0.5 }, wall, screen);
  expect(toWall(far, [100, 250])[0]).toBeLessThanOrEqual(2000);
  expect(toWall(far, [200, 375])[1]).toBeGreaterThanOrEqual(0);
  expect(clampView({ x: 0, y: 0, scale: 0.0001 }, wall, screen).scale).toBeCloseTo(0.2, 5);
  expect(clampView({ x: 0, y: 0, scale: 99 }, wall, screen).scale).toBe(3);
});

test('no empty strip beside the wall while there is more wall to show', () => {
  // A climb on the left of a wide wall, on a phone.
  const wide = { width: 2000, height: 1700 }, phone = { width: 393, height: 480 };
  const v = coverView(fitView({ x: 0, y: 0, w: 1300, h: 1700 }, phone, { top: 60, bottom: 26 }), wide, phone);
  expect(v.x).toBe(0);
  const right = coverView(fitView({ x: 700, y: 0, w: 1300, h: 1700 }, phone, { top: 60, bottom: 26 }), wide, phone);
  expect(right.x + phone.width / right.scale).toBeCloseTo(2000, 6);
  // Nothing more to show: in the middle.
  const small = coverView(fitView({ x: 0, y: 0, w: 2000, h: 1700 }, { width: 900, height: 480 }), wide, { width: 900, height: 480 });
  expect(small.x + 450 / small.scale).toBeCloseTo(1000, 6);
});
