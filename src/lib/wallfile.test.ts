import { strToU8, zipSync } from 'fflate';
import { expect, test } from 'vitest';
import type { Backup } from '../data/api.ts';
import type { Point } from './types.ts';
import { photoPaths, readWallFile, writeBackup } from './wallfile.ts';

const outline: Point[] = [[0, 0], [30, 0], [30, 30]];
const wall = (id: string, status: 'live' | 'archived', at: string) => ({ id, status, photo: `${id}/photo.jpg`, thumb: `${id}/thumb.jpg`, photoUrl: 'x', thumbUrl: 'x', width: 900, height: 700, publishedAt: at, archivedAt: null });
const climb = (id: string, wallId: string, setterId: string, over = {}) => ({ id, wallId, setterId, name: id, grade: 3, feet: 'any' as const, note: '', status: 'up' as const, createdAt: '2026-12-23T12:00:00Z', holds: [{ holdId: `${wallId}h`, role: 'start' as const }], ...over });
const backup: Backup = {
  walls: [wall('old', 'archived', '2026-01-01'), wall('new', 'live', '2026-06-01')],
  holds: ['old', 'new'].map((w) => ({ id: `${w}h`, wallId: w, outline, area: 450, source: 'ai' as const, createdBy: null })),
  climbs: [climb('a', 'old', 'o'), climb('b', 'new', 'o', { note: 'Gaston catch' }), climb('c', 'new', 'j'), climb('d', 'new', 'o', { status: 'draft' })],
  logs: [], votes: [],
  profiles: [{ id: 'o', name: 'Sam', doodle: 'frog', isOwner: true }, { id: 'j', name: 'jas', doodle: 'bat', isOwner: false }],
};
const photos = new Map(photoPaths(backup).map((p) => [p, new Blob([p])]));

test('a backup gives back its live wall, with holds and climbs, ready to load', async () => {
  const file = await readWallFile(await writeBackup(backup, photos));
  expect(file).toMatchObject({ width: 900, height: 700 });
  expect(await file.photo.text()).toBe('new/photo.jpg');
  expect(await file.thumb.text()).toBe('new/thumb.jpg');
  expect(file.photo.type).toBe('image/jpeg');
  expect(file.holds).toHaveLength(1);
  expect(file.holds[0]).toMatchObject({ outline, source: 'ai' });
  expect(file.climbs.map((c) => [c.name, c.note, c.day, c.holds])).toEqual([
    ['b', 'Gaston catch', '2026-12-23', [{ holdId: file.holds[0].id, role: 'start' }]],
    ['c', 'First set by jas', '2026-12-23', [{ holdId: file.holds[0].id, role: 'start' }]],
  ]);
});

test('loading the same file twice makes separate holds', async () => {
  const blob = await writeBackup(backup, photos);
  const [a, b] = [await readWallFile(blob), await readWallFile(blob)];
  expect(a.holds[0].id).not.toBe(b.holds[0].id);
  expect(a.holds[0].id).not.toBe('newh');
});

test('anything else is refused in words', async () => {
  const say = 'That is not a wall file from this site.';
  await expect(readWallFile(new Blob(['hello']))).rejects.toThrow(say);
  await expect(readWallFile(new Blob([zipSync({ 'a.txt': strToU8('x') }) as BlobPart]))).rejects.toThrow(say);
  await expect(readWallFile(new Blob([zipSync({ 'backup.json': strToU8('{"version":1}') }) as BlobPart]))).rejects.toThrow(say);
});
