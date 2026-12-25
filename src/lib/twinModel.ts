import pair from '../data/twinPair.json';

/** What the photo model sees in a pet, in the terms used to compare two of them. */
export interface PetLook {
  /** One number per name in twinPair.json: dog, main colour, fur and so on. */
  looks: number[];
  /** Unit vector that stays close between photos of the same pet. */
  same: number[];
  /** Log odds of a wait over 100 days, going by the photo alone. For the wait model. */
  wait?: number;
}

export interface TwinWeights {
  looks: { weights: number[][]; bias: number[] };
  same: { weights: number[][]; bias: number[] };
}

/** Square root of the share of each of 64 colours in the middle of a 224 x 224 RGB photo. */
export function middlePalette(rgb: Uint8ClampedArray, size = 224): Float32Array {
  const out = new Float32Array(64);
  const edge = Math.floor(size / 5);
  for (let y = edge; y < size - edge; y++) {
    for (let x = edge; x < size - edge; x++) {
      const i = (y * size + x) * 3;
      out[(rgb[i] >> 6) * 16 + (rgb[i + 1] >> 6) * 4 + (rgb[i + 2] >> 6)]++;
    }
  }
  const n = (size - 2 * edge) ** 2;
  return out.map((v) => Math.sqrt(v / n));
}

const times = ({ weights, bias }: TwinWeights['looks'], x: number[]) =>
  weights.map((w, k) => w.reduce((s, v, i) => s + v * x[i], bias[k]));

export function readLook(features: Float32Array, palette: Float32Array, model: TwinWeights): PetLook {
  const x = [...features];
  const same = times(model.same, x);
  const length = Math.hypot(...same);
  return { looks: times(model.looks, [...x, ...palette]), same: same.map((v) => v / length) };
}

/** Higher means more alike. Weights were learned from which pets rescuers describe the same way. */
export function lookScore(a: PetLook, b: PetLook): number {
  const w = pair.weights;
  const apart = a.looks.reduce((s, v, i) => s + w[i] * Math.abs(v - b.looks[i]), pair.bias);
  return apart + w[a.looks.length] * a.same.reduce((s, v, i) => s + v * b.same[i], 0);
}

/** What the site may say out loud: colours it was right about at least 85% of the time. */
export function sees({ looks }: PetLook): { species: 'dog' | 'cat'; colours: string[] } {
  const colours = Object.entries(pair.say)
    .filter(([name, cut]) => looks[pair.names.indexOf(name)] >= cut)
    .map(([name]) => name.replace('some ', ''));
  return { species: looks[0] > 0.5 ? 'dog' : 'cat', colours };
}
