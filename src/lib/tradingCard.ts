import type { TwinMatch } from '../types';
import { drawCover, loadImage } from './dotField';
import type { AnalyzedPetPhoto } from './imageBrowser';

const W = 1080;
const H = 1350;
const BLUSH = '#ffb0c4';
const SKY = '#a9ccff';
const BLUE = '#2b3ad2';
const INK = '#1b1033';

function fitText(ctx: CanvasRenderingContext2D, text: string, max: number, size: number, font: string, weight: number) {
  let s = size;
  do {
    ctx.font = `${weight} ${s}px ${font}`;
    s -= 2;
  } while (ctx.measureText(text).width > max && s > 18);
}

/** Draws the twin card: home on the pink half, still waiting on the blue. */
export async function renderTradingCard(
  canvas: HTMLCanvasElement,
  photo: AnalyzedPetPhoto,
  match: TwinMatch,
  note: string,
): Promise<void> {
  const [mine, twin] = await Promise.all([
    loadImage(photo.previewUrl),
    loadImage(match.pet.photoUrl ?? photo.previewUrl),
    document.fonts.load('900 80px "Anybody"'),
    document.fonts.load('600 32px "Instrument Sans"'),
  ]);
  const display = '"Anybody", Impact, system-ui, sans-serif';
  const body = '"Instrument Sans", system-ui, sans-serif';
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const half = W / 2;
  const pad = 44;
  const room = half - pad * 2;
  const sides = [
    { x: 0, ground: BLUSH, img: mine, name: photo.label, about: 'has a home' },
    { x: half, ground: SKY, img: twin, name: match.pet.name, about: `waiting, day ${match.pet.daysWaiting}` },
  ];
  for (const s of sides) {
    ctx.fillStyle = s.ground;
    ctx.fillRect(s.x, 0, half, H);
    drawCover(ctx, s.img, s.x, 0, half, 800);
    ctx.fillStyle = INK;
    fitText(ctx, s.name, room, 116, display, 900);
    ctx.fillText(s.name, s.x + pad, 936);
    fitText(ctx, s.about, room, 46, body, 600);
    ctx.fillText(s.about, s.x + pad, 1004);
  }

  ctx.fillStyle = BLUE;
  ctx.fillRect(0, 1072, W, H - 1072);
  ctx.fillStyle = '#ffffff';
  fitText(ctx, note, W - pad * 2, 58, display, 900);
  ctx.fillText(note, pad, 1180);
  ctx.font = `500 30px ${body}`;
  ctx.fillText(match.pet.id.startsWith('own-')
      ? 'Next in Line demonstration. No payment was taken.'
      : 'Next in Line demonstration. Example rescue, no payment taken.', pad, 1290);
}

const fileName = (petName: string) => `next-in-line-${petName.toLowerCase().replace(/\s+/g, '-')}.png`;

export function downloadCard(canvas: HTMLCanvasElement, petName: string) {
  const link = document.createElement('a');
  link.download = fileName(petName);
  link.href = canvas.toDataURL('image/png');
  link.click();
}

/** Phones can hand the picture straight to WhatsApp and others; most computers can't. */
export const canShareCard = () =>
  Boolean(navigator.canShare?.({ files: [new File([''], 'card.png', { type: 'image/png' })] }));

export async function shareCard(canvas: HTMLCanvasElement, petName: string, text: string) {
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
  if (!blob) return;
  const files = [new File([blob], fileName(petName), { type: 'image/png' })];
  await navigator.share({ files, text }).catch((e: Error) => {
    if (e.name !== 'AbortError') downloadCard(canvas, petName);
  });
}
