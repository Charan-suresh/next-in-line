/** Input size and scaling the encoder was trained with. */
const SIZE = 224;
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** Triangle-filter weights for one axis, as Pillow's BILINEAR resize computes them. */
function filterWeights(inSize: number, offset: number, side: number) {
  const scale = side / SIZE;
  const support = Math.max(scale, 1);
  return Array.from({ length: SIZE }, (_, i) => {
    const centre = offset + (i + 0.5) * scale;
    const from = Math.max(0, Math.trunc(centre - support + 0.5));
    const to = Math.min(inSize, Math.trunc(centre + support + 0.5));
    const w = Array.from({ length: to - from }, (_, k) =>
      Math.max(0, 1 - Math.abs(from + k + 0.5 - centre) / support),
    );
    const sum = w.reduce((a, b) => a + b, 0);
    return { from, w: w.map((v) => v / sum) };
  });
}

/**
 * Centre-crop to a square and shrink to 224 x 224, giving 8-bit RGB.
 * Browsers each shrink photos their own way, which would shift the score, so
 * this repeats what training did (notebook/train_photo_model.py, load_square).
 */
export function squarePixels({ data, width, height }: Pixels): Uint8ClampedArray {
  const side = Math.min(width, height);
  const cols = filterWeights(width, Math.floor((width - side) / 2), side);
  const rows = filterWeights(height, Math.floor((height - side) / 2), side);
  const first = rows[0].from;
  const last = rows[SIZE - 1].from + rows[SIZE - 1].w.length;

  const across = new Uint8ClampedArray((last - first) * SIZE * 3);
  for (let y = first; y < last; y++) {
    for (let x = 0; x < SIZE; x++) {
      const { from, w } = cols[x];
      for (let c = 0; c < 3; c++) {
        let v = 0;
        for (let k = 0; k < w.length; k++) v += w[k] * data[(y * width + from + k) * 4 + c];
        across[((y - first) * SIZE + x) * 3 + c] = v;
      }
    }
  }

  const out = new Uint8ClampedArray(SIZE * SIZE * 3);
  for (let y = 0; y < SIZE; y++) {
    const { from, w } = rows[y];
    for (let i = 0; i < SIZE * 3; i++) {
      let v = 0;
      for (let k = 0; k < w.length; k++) v += w[k] * across[(from - first + k) * SIZE * 3 + i];
      out[y * SIZE * 3 + i] = v;
    }
  }
  return out;
}

/** 1 x 3 x 224 x 224 encoder input. */
export function encoderInput(photo: Pixels): Float32Array {
  const rgb = squarePixels(photo);
  const n = SIZE * SIZE;
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 3; c++) out[c * n + i] = (rgb[i * 3 + c] / 255 - MEAN[c]) / STD[c];
  }
  return out;
}

/** Class token beside the mean of the patch tokens, then the ridge head. */
export function headScore(
  tokens: Float32Array,
  dims: number,
  head: { bias: number; weights: number[] },
): number {
  const patches = tokens.length / dims - 1;
  let score = head.bias;
  for (let d = 0; d < dims; d++) {
    let sum = 0;
    for (let t = 1; t <= patches; t++) sum += tokens[t * dims + d];
    score += head.weights[d] * tokens[d] + (head.weights[dims + d] * sum) / patches;
  }
  return score;
}
