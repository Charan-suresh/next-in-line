import type { TwinMatch } from '../types';
import { drawCover, loadImage } from './dotField';
import type { AnalyzedPetPhoto } from './imageBrowser';

const W = 1080;
const H = 1350;
const PINE = '#0f3d33';
const MARIGOLD = '#ffb62e';
const PANDAN = '#dfeedd';
const INK = '#12322a';

function fitText(ctx: CanvasRenderingContext2D, text: string, max: number, size: number, font: string) {
  let s = size;
  do {
    ctx.font = `${s}px ${font}`;
    s -= 2;
  } while (ctx.measureText(text).width > max && s > 18);
}

/** Draws the collector card: your pet and its rescue twin, side by side. */
export async function renderTradingCard(
  canvas: HTMLCanvasElement,
  photo: AnalyzedPetPhoto,
  match: TwinMatch,
  note: string,
): Promise<void> {
  const [mine, twin] = await Promise.all([
    loadImage(photo.previewUrl),
    loadImage(match.pet.photoUrl ?? photo.previewUrl),
    document.fonts.load('80px "Bagel Fat One"'),
    document.fonts.load('600 32px "Instrument Sans"'),
  ]);
  const display = '"Bagel Fat One", system-ui, sans-serif';
  const body = '"Instrument Sans", system-ui, sans-serif';
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = PINE;
  ctx.fillRect(0, 0, W, H);
  drawCover(ctx, mine, 48, 48, 486, 720);
  drawCover(ctx, twin, 546, 48, 486, 720);

  ctx.fillStyle = MARIGOLD;
  ctx.beginPath();
  ctx.arc(540, 768, 92, 0, 7);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.font = `58px ${display}`;
  ctx.fillText('twins', 540, 786);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  const title = `${photo.label} & ${match.pet.name}`;
  fitText(ctx, title, W - 96, 104, display);
  ctx.fillText(title, 48, 970);

  ctx.fillStyle = PANDAN;
  const about = `${match.pet.name} has waited ${match.pet.daysWaiting} days in ${match.pet.state}`;
  fitText(ctx, about, W - 96, 40, body);
  ctx.fillText(about, 48, 1034);

  ctx.setLineDash([14, 14]);
  ctx.strokeStyle = PANDAN;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(48, 1096);
  ctx.lineTo(W - 48, 1096);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = MARIGOLD;
  fitText(ctx, note, W - 96, 46, `${body}`);
  ctx.fillText(note, 48, 1176);
  ctx.fillStyle = PANDAN;
  ctx.font = `28px ${body}`;
  ctx.fillText(match.pet.id.startsWith('own-')
      ? 'PawTwin demo card. Payment simulated.'
      : 'PawTwin demo card. Payment simulated, rescue profile synthetic.', 48, 1290);
}

const fileName = (petName: string) => `pawtwin-${petName.toLowerCase().replace(/\s+/g, '-')}.png`;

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
