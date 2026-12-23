import { loadImage } from './dotField';

type Draw = (ctx: CanvasRenderingContext2D, img: HTMLImageElement, size: number) => void;

const VARIANTS: [name: string, draw: Draw][] = [
  [
    'Too dark',
    (ctx, img, n) => {
      ctx.drawImage(img, 0, 0, n, n);
      ctx.fillStyle = 'rgb(0 0 0 / 0.72)';
      ctx.fillRect(0, 0, n, n);
    },
  ],
  [
    'Out of focus',
    (ctx, img, n) => {
      // Shrinking then enlarging blurs in every browser; ctx.filter doesn't.
      const small = document.createElement('canvas');
      small.width = small.height = 26;
      small.getContext('2d')!.drawImage(img, 0, 0, 26, 26);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(small, 0, 0, n, n);
    },
  ],
  ['As taken', (ctx, img, n) => ctx.drawImage(img, 0, 0, n, n)],
  [
    'Face cut off',
    (ctx, img, n) => {
      const w = img.naturalWidth;
      ctx.drawImage(img, w * 0.4, w * 0.6, w * 0.4, w * 0.4, 0, 0, n, n);
    },
  ],
];

/** One demo portrait spoiled three ways, so visitors can try the picker without photos. */
export async function sampleSet(url: string): Promise<File[]> {
  const img = await loadImage(url);
  return Promise.all(
    VARIANTS.map(([name, draw]) => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 512;
      draw(canvas.getContext('2d')!, img, 512);
      return new Promise<File>((resolve, reject) =>
        canvas.toBlob(
          (blob) =>
            blob
              ? resolve(new File([blob], name, { type: 'image/jpeg' }))
              : reject(new Error('Could not make the sample photos.')),
          'image/jpeg',
          0.9,
        ),
      );
    }),
  );
}
