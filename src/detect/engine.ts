import type { InferenceSession, Tensor } from 'onnxruntime-web';
import { area, bounds, type Box } from '../lib/geometry.ts';
import type { Point } from '../lib/types.ts';
import { bestTile, decodeBoxes, overlap, planTiles, VIEW, type Tile } from './decode.ts';
import { oval, readMask, roughness, type Mask } from './polygon.ts';

const DETECT = 2560;
const MEAN = [0.485, 0.456, 0.406], SPREAD = [0.229, 0.224, 0.225];
const MASK = 256 * 256;
const BATCH = 16;

type Ort = typeof import('onnxruntime-web');
type Seen = Record<string, Tensor>;

/** Finds holds in a wall photo and outlines them. Runs in a worker, on the owner's own device. */
export class Engine {
  private models = new Map<string, InferenceSession>();
  private tiles: Tile[] = [];
  private seen: Seen[] = [];

  constructor(private ort: Ort, private folder: string, private photo: ImageBitmap, private providers: string[]) {
    this.tiles = planTiles(photo.width, photo.height);
  }

  private async model(name: string): Promise<InferenceSession> {
    const ready = this.models.get(name);
    if (ready) return ready;
    const file = await fetch(`${this.folder}${name}.onnx`);
    if (!file.ok) throw new TypeError('Failed to fetch');
    const session = await this.ort.InferenceSession.create(await file.arrayBuffer(), { executionProviders: this.providers });
    this.models.set(name, session);
    return session;
  }
  private async drop(name: string) {
    const session = this.models.get(name);
    this.models.delete(name);
    await session?.release();
  }

  /** Part of the photo as the numbers a model reads, padded at the right and bottom. */
  private pixels(crop: { x: number; y: number; w: number; h: number }, size: number, scale: number, value: (v: number, channel: number) => number, pad: number) {
    const canvas = new OffscreenCanvas(size, size);
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.fillStyle = `rgb(${pad},${pad},${pad})`;
    ctx.fillRect(0, 0, size, size);
    ctx.imageSmoothingQuality = 'high';
    const w = Math.round(crop.w * scale), h = Math.round(crop.h * scale);
    ctx.drawImage(this.photo, crop.x, crop.y, crop.w, crop.h, 0, 0, w, h);
    const rgba = ctx.getImageData(0, 0, size, size).data;
    const n = size * size;
    const out = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) out[c * n + i] = value(rgba[4 * i + c] / 255, c);
    return new this.ort.Tensor('float32', out, [1, 3, size, size]);
  }

  /** Looks at one tile. Slow, so the result is kept for later taps. */
  private async look(i: number): Promise<Seen> {
    if (!this.seen[i]) {
      const encoder = await this.model('sam-encoder');
      const t = this.tiles[i];
      const input = this.pixels(t, VIEW, t.scale, (v, c) => (v - MEAN[c]) / SPREAD[c], 124);
      const out = await encoder.run({ [encoder.inputNames[0]]: input });
      input.dispose();
      this.seen[i] = { image_embeddings: out.image_embeddings, image_positional_embeddings: out.image_positional_embeddings };
    }
    return this.seen[i];
  }

  /** Asks for masks. Each prompt is one tapped point, or two corners of a box. */
  private async masks(i: number, prompts: Point[][], label: number[]): Promise<{ score: number; logits: Float32Array }[][]> {
    const decoder = await this.model('sam-decoder');
    const seen = await this.look(i);
    const t = this.tiles[i];
    const points = Float32Array.from(prompts.flatMap((p) => p.flatMap(([x, y]) => [(x - t.x) * t.scale, (y - t.y) * t.scale])));
    const labels = BigInt64Array.from(prompts.flatMap(() => label.map(BigInt)));
    const out = await decoder.run({
      ...seen,
      input_points: new this.ort.Tensor('float32', points, [1, prompts.length, label.length, 2]),
      input_labels: new this.ort.Tensor('int64', labels, [1, prompts.length, label.length]),
    });
    const scores = (await out.iou_scores.getData()) as Float32Array;
    const logits = (await out.pred_masks.getData()) as Float32Array;
    const each = scores.length / prompts.length;
    return prompts.map((_, p) => Array.from({ length: each }, (_, m) => ({ score: scores[p * each + m], logits: logits.subarray((p * each + m) * MASK, (p * each + m + 1) * MASK) })));
  }

  /** Every hold on the wall. `progress` counts the looks taken, which is where the time goes. */
  async find(progress: (done: number, total: number) => void): Promise<Point[][]> {
    const { width, height } = this.photo;
    const total = this.tiles.length + 1;
    progress(0, total);
    const detector = await this.model('holds-detect');
    const scale = DETECT / Math.max(width, height);
    const input = this.pixels({ x: 0, y: 0, w: width, h: height }, DETECT, scale, (v) => v, 114);
    const raw = (await detector.run({ [detector.inputNames[0]]: input }))[detector.outputNames[0]];
    input.dispose();
    const boxes = decodeBoxes((await raw.getData()) as Float32Array, raw.dims[2], scale);
    raw.dispose();
    await this.drop('holds-detect'); // it is big, and phones are short of memory
    progress(1, total);

    const result: (Point[] | null)[] = boxes.map(() => null);
    const outline = async (i: number, which: number[]) => {
      for (let from = 0; from < which.length; from += BATCH) {
        const some = which.slice(from, from + BATCH);
        // Asked by its box, and again as if someone tapped its middle. Whichever comes out cleaner wins.
        const byBox = await this.masks(i, some.map((b) => [[boxes[b].x, boxes[b].y], [boxes[b].x + boxes[b].w, boxes[b].y + boxes[b].h]]), [2, 3]);
        const byTap = await this.masks(i, some.map((b) => [[boxes[b].x + boxes[b].w / 2, boxes[b].y + boxes[b].h / 2]]), [1]);
        some.forEach((b, k) => { result[b] = bestInBox(byBox[k], byTap[k], this.tiles[i], boxes[b]); });
      }
    };
    const whole = this.tiles.length - 1;
    const place = boxes.map((b) => bestTile(this.tiles, b));
    for (let i = 0; i < whole; i++) {
      const mine = boxes.flatMap((_, b) => (place[b] === i ? [b] : []));
      if (mine.length) await outline(i, mine);
      progress(i + 2, total);
    }
    // Big holds, and any the close-ups could not outline, get another go from the whole view.
    await outline(whole, boxes.flatMap((_, b) => (result[b] ? [] : [b])));
    progress(total, total);
    return withoutRepeats(result.map((p, b) => p ?? oval(boxes[b])));
  }

  /** The hold at a tapped spot, or null when there is nothing hold-sized there. */
  async outlineAt(at: Point): Promise<Point[] | null> {
    const whole = this.tiles.length - 1;
    const near = bestTile(this.tiles, { x: at[0], y: at[1], w: 0, h: 0 });
    const most = this.photo.width * this.photo.height * 0.04;
    let best: { score: number; mask: Mask } | null = null;
    for (const i of new Set([near, whole])) {
      const [found] = await this.masks(i, [[at]], [1]);
      for (const { score, logits } of found) {
        const mask = readMask(logits, this.tiles[i], at);
        if (mask && mask.area > 60 && mask.area < most && mask.outline.length > 2 && (!best || score > best.score)) best = { score, mask };
      }
      if (best && best.score > 0.93) break;
    }
    return best?.mask.outline ?? null;
  }

  async close() {
    for (const name of [...this.models.keys()]) await this.drop(name);
    this.photo.close();
  }
}

type Found = { score: number; logits: Float32Array };

function bestInBox(byBox: Found[], byTap: Found[], tile: Tile, b: Box): Point[] | null {
  const spare = 0.12 * Math.max(b.w, b.h);
  const near = { x: b.x - spare, y: b.y - spare, w: b.w + 2 * spare, h: b.h + 2 * spare };
  let best: Point[] | null = null, most = -Infinity;
  const consider = (found: Found[], fits: (m: Mask) => boolean) => {
    for (const { score, logits } of found) {
      const mask = readMask(logits, tile);
      if (!mask || mask.outline.length < 3 || !fits(mask)) continue;
      const worth = score - 0.6 * (roughness(mask.outline) - 1);
      if (worth > most) { most = worth; best = mask.outline; }
    }
  };
  consider(byBox, (m) => m.area > 0.25 * b.w * b.h && m.insideOf(near) > 0.88);
  // A tap can land on the wrong thing, so its answer has to be about the size and place of the box.
  consider(byTap, (m) => overlap(bounds([m.outline]), b) > 0.55);
  return best;
}

/** Two boxes can end up on the same hold. Keeps one of each. */
function withoutRepeats(outlines: Point[][]): Point[][] {
  const middle = (p: Point[]): Point => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
  const kept: { p: Point[]; size: number; at: Point }[] = [];
  for (const p of outlines) {
    const size = area(p), at = middle(p);
    if (size < 20) continue;
    if (!kept.some((k) => Math.hypot(k.at[0] - at[0], k.at[1] - at[1]) < 0.2 * Math.sqrt(size) && size / k.size > 0.6 && size / k.size < 1.6)) kept.push({ p, size, at });
  }
  return kept.map((k) => k.p);
}
