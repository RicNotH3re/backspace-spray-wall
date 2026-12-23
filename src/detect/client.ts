import { ApiError } from '../data/api.ts';
import type { Point } from '../lib/types.ts';
import type { Answer, Ask } from './worker.ts';

export interface Detector {
  /** Finds every hold. Takes about a minute on a computer. */
  find(progress: (done: number, total: number) => void): Promise<Point[][]>;
  /** Outlines the hold at a spot, or gives back null. */
  outlineAt(at: Point): Promise<Point[] | null>;
  close(): void;
}

type Asked = Ask extends infer A ? (A extends { id: number } ? Omit<A, 'id'> : never) : never;

export async function openDetector(photo: ImageBitmap): Promise<Detector> {
  // The demo wall is a drawing, so it brings its own finder.
  if (import.meta.env.MODE === 'demo') {
    const pretend = (window as { demoDetector?: (photo: ImageBitmap) => Detector }).demoDetector;
    if (pretend) return pretend(photo);
  }
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  const waiting = new Map<number, { done(v: unknown): void; fail(e: Error): void; progress?(a: number, b: number): void }>();
  let next = 0;
  const failAll = (message: string) => { for (const w of waiting.values()) w.fail(new ApiError(message)); waiting.clear(); };
  worker.onmessage = ({ data }: MessageEvent<Answer>) => {
    const w = waiting.get(data.id);
    if (!w) return;
    if ('progress' in data) { w.progress?.(...data.progress); return; }
    waiting.delete(data.id);
    if ('ok' in data) w.done(data.ok);
    else {
      console.warn('Hold finder:', data.failed);
      w.fail(new ApiError(/fetch/i.test(data.failed) ? 'The hold finder could not download. Check your signal and try again.' : 'The hold finder could not run here. Try a computer, or draw the holds by hand.'));
    }
  };
  worker.onerror = () => failAll('The hold finder could not run here. Try a computer, or draw the holds by hand.');
  const ask = <T>(what: Asked, progress?: (a: number, b: number) => void, move: Transferable[] = []) =>
    new Promise<T>((done, fail) => {
      const id = next++;
      waiting.set(id, { done: done as (v: unknown) => void, fail, progress });
      worker.postMessage({ id, ...what }, move);
    });
  await ask({ do: 'open', photo, folder: new URL('./models/', document.baseURI).href }, undefined, [photo]);
  return {
    find: (progress) => ask<Point[][]>({ do: 'find' }, progress),
    outlineAt: (at) => ask<Point[] | null>({ do: 'outline', at }),
    close: () => { failAll('Stopped.'); worker.terminate(); },
  };
}
