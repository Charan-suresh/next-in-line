import type { TwinMatch } from '../types';
import type { AnalyzedPetPhoto } from './imageBrowser';

export function downloadTradingCard(
  photo: AnalyzedPetPhoto,
  match: TwinMatch,
  sponsorNote: string,
): void {
  const width = 720;
  const height = 420;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#fff7ed');
  grad.addColorStop(0.55, '#fdece4');
  grad.addColorStop(1, '#e6f6f4');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Outer card frame
  ctx.strokeStyle = '#e05a2b';
  ctx.lineWidth = 8;
  ctx.strokeRect(16, 16, width - 32, height - 32);

  // Header badge
  ctx.fillStyle = '#e05a2b';
  ctx.fillRect(44, 44, 240, 32);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
  ctx.fillText('PAWTWIN · AI FUR GOOD', 58, 65);

  // Main title
  ctx.fillStyle = '#221b16';
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Rescue Twin: ${match.pet.name}`, 44, 128);

  ctx.fillStyle = '#66584d';
  ctx.font = '18px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `${match.pet.breed} · ${match.pet.state} · Waiting ${match.pet.daysWaiting} days`,
    44,
    160,
  );

  // Score tiles
  const drawTile = (
    x: number,
    y: number,
    w: number,
    label: string,
    value: string,
    color: string,
  ) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y, w, 92);
    ctx.strokeStyle = '#eadfd4';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, 92);
    ctx.fillStyle = '#66584d';
    ctx.font = 'bold 12px system-ui, -apple-system, sans-serif';
    ctx.fillText(label.toUpperCase(), x + 16, y + 28);
    ctx.fillStyle = color;
    ctx.font = 'bold 32px system-ui, -apple-system, sans-serif';
    ctx.fillText(value, x + 16, y + 70);
  };

  drawTile(
    44,
    194,
    196,
    'Pawpularity',
    `${photo.analysis.pawpularityScore}/100`,
    '#e05a2b',
  );
  drawTile(
    260,
    194,
    196,
    'Visual Match',
    `${Math.round(match.visualSimilarity * 100)}%`,
    '#0f766e',
  );
  drawTile(
    476,
    194,
    200,
    'Photo Grade',
    `Grade ${photo.analysis.grade}`,
    '#b45309',
  );

  // Sponsor note footer
  ctx.fillStyle = '#221b16';
  ctx.font = 'bold 18px system-ui, -apple-system, sans-serif';
  ctx.fillText(sponsorNote, 44, 340);

  ctx.fillStyle = '#66584d';
  ctx.font = '14px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    'Generated locally in-browser · Demo card (simulated fundraising prototype for PetFinder.my)',
    44,
    370,
  );

  const link = document.createElement('a');
  link.download = `pawtwin-${match.pet.name.toLowerCase().replace(/\s+/g, '-')}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
