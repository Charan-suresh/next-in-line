import field from '../data/petField.json';
import { cutout, cutoutUrl } from './cutouts';
import { loadImage, seededRandom, type DotState } from './dotField';

export type FieldView = 'wait' | 'photos' | 'rescuer';

export const TOTAL_PETS = field.total;
const LONG_WAIT = 4; // AdoptionSpeed 4: not adopted after 100 days

/** One entry per pet, expanded from the exported joint counts. */
const pets = (field.cells as number[][]).flatMap(([speed, photos, rescuer, n]) =>
  Array.from({ length: n }, () => ({ speed, photos, rescuer })),
);

export const LONG_WAIT_PETS = pets.filter((p) => p.speed === LONG_WAIT).length;

/** Blue: still waiting. Rose: home. */
const WAITING = [43, 58, 210];
const HOME = [207, 22, 87];

const VIEWS = {
  wait: { key: 'speed', labels: ['Same day', '1–7 days', '8–30 days', '31–90 days', 'Over 100'] },
  photos: { key: 'photos', labels: ['No photos', '1 photo', '2–3', '4–6', '7 or more'] },
  rescuer: { key: 'rescuer', labels: ['1–2 pets', '3–9 pets', '10 or more'] },
} as const;

const FLOOR = 0.88;
const CEILING = 0.1;
const FILL = 0.84;

export interface FieldColumn {
  label: string;
  count: number;
  /** Share of this column still listed after 100 days. */
  longShare: number;
  shareOfAll: number;
  /** Top edge of the column, 0..1 of the canvas height. */
  top: number;
}

function layout(view: FieldView) {
  const { key, labels } = VIEWS[view];
  const groups = labels.map((_, g) =>
    pets
      .map((p, i) => ({ i, long: p.speed === LONG_WAIT, g: p[key] }))
      .filter((p) => p.g === g)
      .sort((a, b) => Number(b.long) - Number(a.long)),
  );
  const colW = 1 / labels.length;
  const biggest = Math.max(...groups.map((g) => g.length));
  let pitch = Math.sqrt((colW * FILL * (FLOOR - CEILING)) / biggest);
  let perRow = Math.floor((colW * FILL) / pitch);
  while (Math.ceil(biggest / perRow) * pitch > FLOOR - CEILING) {
    pitch *= 0.995;
    perRow = Math.floor((colW * FILL) / pitch);
  }
  return { groups, labels, colW, pitch, perRow };
}

export function columnsFor(view: FieldView): FieldColumn[] {
  const { groups, labels, pitch, perRow } = layout(view);
  return groups.map((g, i) => ({
    label: labels[i],
    count: g.length,
    longShare: g.filter((p) => p.long).length / g.length,
    shareOfAll: g.length / TOTAL_PETS,
    top: FLOOR - Math.ceil(g.length / perRow) * pitch,
  }));
}

export function columnState(view: FieldView): DotState {
  const { groups, colW, pitch, perRow } = layout(view);
  const n = pets.length;
  const s: DotState = {
    xy: new Float32Array(n * 2),
    size: new Float32Array(n).fill(pitch * 0.86),
    rgb: new Uint8Array(n * 3),
  };
  groups.forEach((group, g) => {
    const left = g * colW + (colW - perRow * pitch) / 2;
    group.forEach((p, slot) => {
      s.xy[p.i * 2] = left + ((slot % perRow) + 0.5) * pitch;
      s.xy[p.i * 2 + 1] = FLOOR - (Math.floor(slot / perRow) + 0.5) * pitch;
      s.rgb.set(p.long ? WAITING : HOME, p.i * 3);
    });
  });
  return s;
}

function shuffled<T>(items: T[], seed: number): T[] {
  const next = seededRandom(seed);
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const SIDE = 560; // the size the portraits are sampled at
const EYE_GAP = 0.27; // both faces are scaled until their eyes are this far apart
const EYE_LINE = 0.44;

/** The pet's pixels, turned and scaled so its eyes sit level on the eye line. */
async function facePixels(name: string) {
  const { face } = cutout(name)!;
  const img = await loadImage(cutoutUrl(name));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIDE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const scale = (EYE_GAP / face.eyes) * SIDE;
  ctx.translate(SIDE / 2, SIDE * EYE_LINE);
  ctx.rotate((-face.tilt * Math.PI) / 180);
  ctx.drawImage(img, -face.x * scale, -face.y * scale, scale, scale);
  return ctx.getImageData(0, 0, SIDE, SIDE).data;
}

interface Spot { x: number; y: number; rgb: [number, number, number] }

/** Exactly `count` evenly spaced spots on one half of a face, starting at the join. */
function halfSpots(px: Uint8ClampedArray, left: boolean, count: number): { spots: Spot[]; pitch: number } {
  const at = (pitch: number) => {
    const spots: Spot[] = [];
    for (let y = pitch / 2; y < 1; y += pitch) {
      for (let u = pitch / 2; u < 0.5; u += pitch) {
        const x = left ? 0.5 - u : 0.5 + u;
        const i = (Math.floor(y * SIDE) * SIDE + Math.floor(x * SIDE)) * 4;
        if (px[i + 3] > 140) spots.push({ x, y, rgb: [px[i], px[i + 1], px[i + 2]] });
      }
    }
    return spots;
  };
  let tight = 0.003;
  let loose = 0.05;
  for (let i = 0; i < 24; i++) {
    const mid = (tight + loose) / 2;
    if (at(mid).length >= count) tight = mid;
    else loose = mid;
  }
  // The few left over come off the lowest row, at the outer edge.
  return { spots: at(tight).slice(0, count), pitch: tight };
}

const brightness = ([r, g, b]: Spot['rgb']) => (0.3 * r + 0.59 * g + 0.11 * b) / 255;

/** Print one half in a single ink: the darker the photo, the bigger the dot. */
function inkSizes(spots: Spot[], pitch: number) {
  const sorted = spots.map((s) => brightness(s.rgb)).sort((a, b) => a - b);
  const lo = sorted[Math.floor(sorted.length * 0.03)];
  const hi = sorted[Math.floor(sorted.length * 0.97)];
  return spots.map((s) => {
    const light = Math.min(1, Math.max(0, (brightness(s.rgb) - lo) / (hi - lo)));
    return pitch * (1.4 - 1.08 * light);
  });
}

/**
 * One face from two pets. The left half has a dot for every pet that found a
 * home, in the photo's own colours. The right half has one for every pet still
 * listed after 100 days, in blue ink. With the same pet twice, the left half is
 * left as an ink outline of whoever is missing.
 */
export async function splitState(mine: string, twin: string): Promise<DotState> {
  const [a, b] = await Promise.all([facePixels(mine), facePixels(twin)]);
  const home = halfSpots(a, true, TOTAL_PETS - LONG_WAIT_PETS);
  const waiting = halfSpots(b, false, LONG_WAIT_PETS);
  const missing = mine === twin;
  const homeSizes = missing ? inkSizes(home.spots, home.pitch) : home.spots.map(() => home.pitch * 1.3);
  const waitSizes = inkSizes(waiting.spots, waiting.pitch);
  const homeOrder = shuffled(home.spots.map((_, i) => i), 12);
  const waitOrder = shuffled(waiting.spots.map((_, i) => i), 11);

  const n = pets.length;
  const s: DotState = { xy: new Float32Array(n * 2), size: new Float32Array(n), rgb: new Uint8Array(n * 3) };
  pets.forEach((p, i) => {
    const long = p.speed === LONG_WAIT;
    const k = (long ? waitOrder.pop() : homeOrder.pop()) ?? 0;
    const spot = (long ? waiting : home).spots[k];
    s.xy.set([spot.x, spot.y], i * 2);
    s.size[i] = (long ? waitSizes : homeSizes)[k];
    s.rgb.set(long ? WAITING : missing ? HOME : spot.rgb, i * 3);
  });
  return s;
}

/** Dots strewn across the canvas, used as the opening frame. */
export function scatterState(like: DotState): DotState {
  const next = seededRandom(3);
  return {
    xy: like.xy.map(() => next() * 1.6 - 0.3),
    size: like.size.map((v) => v * 0.6),
    rgb: like.rgb,
  };
}
