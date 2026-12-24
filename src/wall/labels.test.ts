import { expect, test } from 'vitest';
import type { Box } from '../lib/geometry.ts';
import { labelBox, placeLabels, type Spot } from './labels.ts';

const wall: Box = { x: 0, y: 0, w: 2000, h: 1700 };
const scale = 0.3;
const hits = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const check = (spots: Spot[], others: Box[] = [], inside = wall) => {
  const places = placeLabels(spots, [...spots.map((s) => s.box), ...others], inside, scale);
  const boxes = spots.map((s, i) => labelBox(s, places[i], scale));
  boxes.forEach((b, i) => {
    for (const h of [...spots.map((s) => s.box), ...others]) expect(hits(b, h), `label ${i} on a hold`).toBe(false);
    boxes.slice(i + 1).forEach((c) => expect(hits(b, c), 'two labels').toBe(false));
    expect(b.x).toBeGreaterThanOrEqual(inside.x);
    expect(b.x + b.w).toBeLessThanOrEqual(inside.x + inside.w);
    expect(b.y).toBeGreaterThanOrEqual(inside.y);
  });
  return places;
};

test('a label goes above its hold when nothing is there', () => {
  expect(check([{ box: { x: 900, y: 900, w: 80, h: 60 }, text: 'Start' }])).toEqual([[0, -1]]);
});

test('two starts side by side: neither label covers the other hold', () => {
  check([{ box: { x: 510, y: 1070, w: 130, h: 200 }, text: 'Start' }, { box: { x: 420, y: 1200, w: 90, h: 60 }, text: 'Start' }]);
});

test('two rails one above the other each get a label that can be read', () => {
  check([{ box: { x: 300, y: 190, w: 480, h: 60 }, text: 'Top' }, { box: { x: 340, y: 255, w: 290, h: 25 }, text: 'Top' }]);
});

test('labels keep off the other holds of the climb and stay on the wall', () => {
  check([{ box: { x: 0, y: 40, w: 60, h: 60 }, text: 'Top' }, { box: { x: 1930, y: 800, w: 70, h: 70 }, text: 'Start' }], [{ x: 1900, y: 700, w: 100, h: 70 }]);
});

test('a label never hides under the buttons at the top of the screen', () => {
  // The buttons cover everything above 60 on the wall. Above the hold is the first choice, but it is taken.
  expect(check([{ box: { x: 900, y: 90, w: 120, h: 80 }, text: 'Top' }], [], { x: 0, y: 60, w: 2000, h: 1640 })).toEqual([[0, 1]]);
});
