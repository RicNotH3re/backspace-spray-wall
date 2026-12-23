import * as ort from 'onnxruntime-web/webgpu';
import type { Point } from '../lib/types.ts';
import { Engine } from './engine.ts';

export type Ask = { id: number } & ({ do: 'open'; photo: ImageBitmap; folder: string } | { do: 'find' } | { do: 'outline'; at: Point } | { do: 'close' });
export type Answer = { id: number } & ({ progress: [number, number] } | { ok: unknown } | { failed: string });

// Threads need headers a free host can't send.
ort.env.wasm.numThreads = 1;
ort.env.logLevel = 'error';

let engine: Engine | null = null;
let again: (() => Promise<Engine>) | null = null;
const answer = (a: Answer) => postMessage(a);

async function run<T>(job: (e: Engine) => Promise<T>): Promise<T> {
  if (!engine) throw new Error('not open');
  try {
    return await job(engine);
  } catch (e) {
    // Some graphics chips can't run the models. The slower way works everywhere.
    if (!again || /fetch/i.test(String(e))) throw e;
    engine = await again();
    again = null;
    return job(engine);
  }
}

/** One job at a time: a model can't look at two things at once. */
let line: Promise<void> = Promise.resolve();
onmessage = ({ data }: MessageEvent<Ask>) => { line = line.then(() => work(data)); };

async function work(ask: Ask): Promise<void> {
  const { id } = ask;
  try {
    if (ask.do === 'open') {
      const { photo, folder } = ask;
      const fast = 'gpu' in navigator && !!(await (navigator as { gpu?: { requestAdapter(): Promise<unknown> } }).gpu?.requestAdapter().catch(() => null));
      again = fast ? async () => new Engine(ort, folder, photo, ['wasm']) : null;
      engine = new Engine(ort, folder, photo, fast ? ['webgpu', 'wasm'] : ['wasm']);
      answer({ id, ok: null });
    } else if (ask.do === 'find') {
      answer({ id, ok: await run((e) => e.find((done, total) => answer({ id, progress: [done, total] }))) });
    } else if (ask.do === 'outline') {
      answer({ id, ok: await run((e) => e.outlineAt(ask.at)) });
    } else {
      await engine?.close();
      engine = null;
      answer({ id, ok: null });
    }
  } catch (e) {
    answer({ id, failed: String(e) });
  }
}
