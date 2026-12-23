import type { ShelterPet } from '../types';
import { loadImage } from './dotField';
import { type Listing, toPet } from './listing';
import { extractImageFeatures } from './scoring';

function shrink(img: HTMLImageElement, longest: number) {
  const scale = Math.min(1, longest / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Phone photos are huge; keep only a small copy once one has been read. */
export const smallCopy = async (url: string) =>
  shrink(await loadImage(url), 900).toDataURL('image/jpeg', 0.85);

const LINK_PHOTO_BYTES = 7000;

/** The photo that travels inside a link: the best one that fits the budget. */
export async function linkPhoto(url: string): Promise<Uint8Array> {
  const img = await loadImage(url);
  let smallest: Blob | null = null;
  for (const size of [360, 300, 240, 180]) {
    const canvas = shrink(img, size);
    for (const quality of [0.7, 0.55, 0.4]) {
      // Browsers that can't write WebP hand back a PNG, so ask those for a JPEG.
      let blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/webp', quality));
      if (blob?.type !== 'image/webp') {
        blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', quality));
      }
      if (!blob) continue;
      if (!smallest || blob.size < smallest.size) smallest = blob;
      if (blob.size <= LINK_PHOTO_BYTES) return new Uint8Array(await blob.arrayBuffer());
    }
  }
  if (!smallest) throw new Error('This browser could not prepare the photo.');
  return new Uint8Array(await smallest.arrayBuffer());
}

/** Measures the photo's colours so the pet can be matched like any other. */
export async function buildPet(listing: Listing, photoUrl: string): Promise<ShelterPet> {
  const img = await loadImage(photoUrl);
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, 96, 96);
  return toPet(listing, photoUrl, extractImageFeatures(ctx.getImageData(0, 0, 96, 96)));
}
