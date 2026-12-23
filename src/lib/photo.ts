import { ApiError } from '../data/api.ts';
import type { Box } from './geometry.ts';

const PHOTO = 2400, THUMB = 800;

/** Opens a photo the right way up, whatever way the phone was held. */
export async function readPhoto(file: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new ApiError('Can’t read that photo. Save it as a JPEG and try again.');
  }
}

/** Cuts the photo to the wall, in a big size for climbing and a small one for lists. */
export async function cropPhoto(photo: ImageBitmap, box: Box): Promise<{ photo: Blob; thumb: Blob; width: number; height: number }> {
  const sized = async (longest: number, quality: number) => {
    const scale = Math.min(1, longest / Math.max(box.w, box.h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(box.w * scale);
    canvas.height = Math.round(box.h * scale);
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(photo, box.x, box.y, box.w, box.h, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality));
    if (!blob) throw new ApiError('That photo is too big for this device. Try a computer.');
    return { blob, width: canvas.width, height: canvas.height };
  };
  const big = await sized(PHOTO, 0.86), small = await sized(THUMB, 0.8);
  return { photo: big.blob, thumb: small.blob, width: big.width, height: big.height };
}
