import { describe, expect, it } from 'vitest';
import head from '../data/photoHead.json';
import model from '../data/photoModel.json';
import faults from '../data/photoFaults.json';
import { encoderInput, findFault, linear, photoFeatures, squarePixels } from './photoInput';
import { FAULT_TEXT, scoreThird } from './photoModel';

function picture(width: number, height: number, at: (x: number, y: number) => number[]) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) data.set([...at(x, y), 255], (y * width + x) * 4);
  }
  return { data, width, height };
}

describe('photo model input', () => {
  it('keeps a 224 x 224 photo exactly as it is', () => {
    const p = picture(224, 224, (x, y) => [x, y, (x * y) % 256]);
    const out = squarePixels(p);
    expect([...out.slice(0, 3)]).toEqual([0, 0, 0]);
    expect([...out.slice((10 * 224 + 7) * 3, (10 * 224 + 7) * 3 + 3)]).toEqual([7, 10, 70]);
  });

  it('crops the centre of wide and tall photos', () => {
    const inMiddle = (v: number) => (v >= 300 && v < 900 ? [0, 200, 0] : [255, 0, 0]);
    for (const p of [
      picture(1200, 600, (x) => inMiddle(x)),
      picture(600, 1200, (_, y) => inMiddle(y)),
    ]) {
      const out = squarePixels(p);
      const middle = (112 * 224 + 112) * 3;
      expect([...out.slice(middle, middle + 3)]).toEqual([0, 200, 0]);
      expect(out[3 * 224 * 3 + 3 * 3]).toBe(0);
    }
  });

  it('enlarges tiny photos without gaps', () => {
    const out = squarePixels(picture(3, 2, () => [90, 90, 90]));
    expect(new Set(out)).toEqual(new Set([90]));
  });

  it('scales colours the way the encoder expects', () => {
    const x = encoderInput(squarePixels(picture(224, 224, () => [255, 0, 255])));
    expect(x).toHaveLength(3 * 224 * 224);
    expect(x[0]).toBeCloseTo((1 - 0.485) / 0.229, 4);
    expect(x[224 * 224]).toBeCloseTo(-0.456 / 0.224, 4);
  });
});

describe('photo model output', () => {
  it('combines the class token with the average patch', () => {
    const tokens = new Float32Array([1, 2, 10, 20, 30, 40]); // class, then two patches
    const x = photoFeatures(tokens, 2);
    expect([...x]).toEqual([1, 2, 20, 30]);
    expect(linear(x, [1, 1, 0.1, 0.1], 5)).toBeCloseTo(13);
  });

  it('names the likeliest fault only when the photo is probably not fine', () => {
    const detector = {
      kinds: ['fine', 'blurry', 'dark'],
      cut: 0.3,
      bias: [0, 0, 0],
      weights: [[0], [1], [2]],
    };
    expect(findFault(new Float32Array([0]), detector)).toBeNull();
    expect(findFault(new Float32Array([3]), detector)).toBe('dark');
    expect(findFault(new Float32Array([-3]), detector)).toBeNull();
  });

  it('ships heads that fit the encoder, with advice for every fault', () => {
    expect(head.weights).toHaveLength(768);
    expect(faults.kinds[0]).toBe('fine');
    expect(faults.bias).toHaveLength(faults.kinds.length);
    for (const w of faults.weights) expect(w).toHaveLength(768);
    expect(Object.keys(FAULT_TEXT)).toEqual(faults.kinds.slice(1));
  });

  it('sorts scores into three groups', () => {
    const [low, high] = model.cuts;
    expect([low - 1, low, high - 0.01, high].map(scoreThird)).toEqual([0, 1, 1, 2]);
  });
});
