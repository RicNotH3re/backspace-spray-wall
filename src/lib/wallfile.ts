import { strFromU8, strToU8, unzip, zip } from 'fflate';
import { ApiError, type Backup, type HoldChange } from '../data/api.ts';
import { today } from './climbing.ts';
import type { ClimbHold, Feet } from './types.ts';

export interface WallFile {
  width: number;
  height: number;
  photo: Blob;
  thumb: Blob;
  holds: HoldChange[];
  climbs: { name: string; grade: number; feet: Feet; note: string; day: string; holds: ClimbHold[] }[];
}

const DATA = 'backup.json';
const REFUSED = 'That is not a wall file from this site.';

export const photoPaths = (backup: Backup) => backup.walls.flatMap((w) => [w.photo, w.thumb]);

/** One zip with everything in it: the data as JSON, and every wall's photos. */
export async function writeBackup(backup: Backup, photos: Map<string, Blob>): Promise<Blob> {
  const files: Record<string, [Uint8Array, { level: 0 | 6 }]> = { [DATA]: [strToU8(JSON.stringify({ version: 1, ...backup })), { level: 6 }] };
  for (const [path, blob] of photos) files[path] = [new Uint8Array(await blob.arrayBuffer()), { level: 0 }];
  return new Promise((done, fail) => zip(files, (e, out) => (e ? fail(e) : done(new Blob([out as BlobPart], { type: 'application/zip' })))));
}

/** The live wall in a backup, or its newest, with fresh ids so it never clashes with a wall already here. */
export async function readWallFile(file: Blob): Promise<WallFile> {
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const files = await new Promise<Record<string, Uint8Array>>((done, fail) => unzip(bytes, (e, out) => (e ? fail(e) : done(out))));
    const data = JSON.parse(strFromU8(files[DATA])) as Backup & { version: number };
    const wall = data.walls.find((w) => w.status === 'live') ?? data.walls.at(-1)!;
    const jpeg = (path: string) => { if (!files[path]) throw new Error(`no ${path}`); return new Blob([files[path] as BlobPart], { type: 'image/jpeg' }); };
    const ids = new Map(data.holds.filter((h) => h.wallId === wall.id).map((h) => [h.id, crypto.randomUUID() as string]));
    return {
      width: wall.width,
      height: wall.height,
      photo: jpeg(wall.photo),
      thumb: jpeg(wall.thumb),
      holds: data.holds.filter((h) => h.wallId === wall.id).map((h) => ({ id: ids.get(h.id)!, outline: h.outline, source: h.source })),
      climbs: data.climbs.filter((c) => c.wallId === wall.id && c.status === 'up').map((c) => {
        const setter = data.profiles.find((p) => p.id === c.setterId);
        return {
          name: c.name, grade: c.grade, feet: c.feet,
          note: c.note || (setter && !setter.isOwner ? `First set by ${setter.name}` : ''),
          day: today(new Date(c.createdAt)),
          holds: c.holds.map((h) => ({ holdId: ids.get(h.holdId)!, role: h.role })),
        };
      }),
    };
  } catch {
    throw new ApiError(REFUSED);
  }
}
