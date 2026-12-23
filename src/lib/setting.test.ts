import { expect, test } from 'vitest';
import { hintFor, tapHold } from './setting.ts';

test('tapping gives a hold the chosen colour, again removes it, another colour changes it', () => {
  let r = tapHold({}, 'a', 'hand');
  expect(r).toEqual({ roles: { a: 'hand' }, note: null });
  expect(tapHold(r.roles, 'a', 'foot').roles).toEqual({ a: 'foot' });
  r = tapHold(r.roles, 'a', 'hand');
  expect(r.roles).toEqual({});
});

test('a third start or top is refused', () => {
  const two = { a: 'start', b: 'start', c: 'top', d: 'top' } as const;
  expect(tapHold(two, 'e', 'start')).toEqual({ roles: two, note: 'Two is the limit. Tap one to remove it.' });
  expect(tapHold(two, 'e', 'top').note).toBe('Two is the limit. Tap one to remove it.');
  expect(tapHold(two, 'e', 'hand').roles).toEqual({ ...two, e: 'hand' });
});

test('hints say what one hold and two holds mean', () => {
  expect(hintFor('start', 0)).toBe('Tap one or two holds to start on.');
  expect(hintFor('start', 1)).toBe('Match on this one, or tap a second for the other hand.');
  expect(hintFor('top', 0)).toBe('Tap one or two holds to finish on.');
  expect(hintFor('top', 2)).toBe('One hand on each.');
  expect(hintFor('hand', 5)).toBe('Tap the holds for hands and feet.');
  expect(hintFor('foot', 0)).toBe('Tap holds that are for feet only.');
});
