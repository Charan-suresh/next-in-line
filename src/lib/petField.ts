import field from '../data/petField.json';
import { loadImage, seededRandom, type DotState } from './dotField';

export type FieldView = 'portrait' | 'wait' | 'photos' | 'rescuer';

export const TOTAL_PETS = field.total;
const LONG_WAIT = 4; // AdoptionSpeed 4: not adopted after 100 days

/** One entry per pet, expanded from the exported joint counts. */
const pets = (field.cells as number[][]).flatMap(([speed, photos, rescuer, n]) =>
  Array.from({ length: n }, () => ({ speed, photos, rescuer })),
);

export const LONG_WAIT_PETS = pets.filter((p) => p.speed === LONG_WAIT).length;

const YELLOW = [255, 200, 30];
const PINK = [255, 178, 203];
/** Pink steps back to lilac in the columns so the yellow share is easy to see. */
const LILAC = [158, 136, 222];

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

function layout(view: Exclude<FieldView, 'portrait'>) {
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

export function columnsFor(view: Exclude<FieldView, 'portrait'>): FieldColumn[] {
  const { groups, labels, pitch, perRow } = layout(view);
  return groups.map((g, i) => ({
    label: labels[i],
    count: g.length,
    longShare: g.filter((p) => p.long).length / g.length,
    shareOfAll: g.length / TOTAL_PETS,
    top: FLOOR - Math.ceil(g.length / perRow) * pitch,
  }));
}

export function columnState(view: Exclude<FieldView, 'portrait'>): DotState {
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
      s.rgb.set(p.long ? YELLOW : LILAC, p.i * 3);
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

/**
 * The dog. `field-portrait.png` packs tone (red), subject mask (green) and
 * which grid cells are used (blue). The mask has exactly as many cells as there
 * are long-waiting pets, so every yellow dot is one of them.
 */
export async function portraitState(): Promise<DotState> {
  const img = await loadImage('/field-portrait.png');
  const N = img.naturalWidth;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = N;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  const px = ctx.getImageData(0, 0, N, N).data;

  const inside: number[] = [];
  const outside: number[] = [];
  for (let c = 0; c < N * N; c++) {
    if (px[c * 4 + 2] < 128) continue;
    (px[c * 4 + 1] > 128 ? inside : outside).push(c);
  }
  const dogCells = shuffled(inside, 11);
  const restCells = shuffled(outside, 12);

  const n = pets.length;
  const s: DotState = {
    xy: new Float32Array(n * 2),
    size: new Float32Array(n),
    rgb: new Uint8Array(n * 3),
  };
  pets.forEach((p, i) => {
    const long = p.speed === LONG_WAIT;
    const cell = (long ? dogCells.pop() : restCells.pop()) ?? 0;
    const tone = px[cell * 4] / 255;
    s.xy[i * 2] = ((cell % N) + 0.5) / N;
    s.xy[i * 2 + 1] = (Math.floor(cell / N) + 0.5) / N;
    s.size[i] = (long ? 0.22 + 0.92 * tone : 0.16 + 0.4 * tone) / N;
    s.rgb.set(long ? YELLOW : PINK, i * 3);
  });
  return s;
}

/** Dots strewn across the canvas, used as the opening frame. */
export function scatterState(like: DotState): DotState {
  const next = seededRandom(3);
  return {
    xy: like.xy.map(() => next() * 1.3 - 0.15),
    size: like.size.map((v) => v * 0.6),
    rgb: like.rgb,
  };
}
