import { describe, expect, it } from 'vitest';
import { SHELTER_PETS } from '../data/shelterPets';
import model from '../data/twinModel.json';
import check from './fixtures/twinCheck.json';
import { rankTwins } from './scoring';
import { lookScore, middlePalette, readLook, sees } from './twinModel';

describe('twin model', () => {
  const [a, b] = check.enc.map((x, i) =>
    readLook(new Float32Array(x), new Float32Array(check.palette[i]), model),
  );

  it('reads and compares pets here as it did in training', () => {
    a.looks.forEach((v, i) => expect(v).toBeCloseTo(check.looks[0][i], 2));
    a.same.forEach((v, i) => expect(v).toBeCloseTo(check.same[0][i], 2));
    expect(lookScore(a, b)).toBeCloseTo(check.score, 1);
    expect(lookScore(a, b)).toBeCloseTo(lookScore(b, a), 6);
  });

  it('finds a pet most like itself', () => {
    for (const pet of SHELTER_PETS) {
      for (const other of SHELTER_PETS.filter((p) => p !== pet)) {
        expect(lookScore(pet.look!, pet.look!)).toBeGreaterThan(lookScore(pet.look!, other.look!));
      }
    }
  });

  it('knows which demo pets are dogs and matches cats with cats', () => {
    for (const pet of SHELTER_PETS) {
      expect(sees(pet.look!).species).toBe(pet.species);
      const others = SHELTER_PETS.filter((p) => p !== pet);
      expect(rankTwins({ features: pet.features, look: pet.look }, 'all', others)[0].pet.species).toBe(pet.species);
    }
  });

  it('counts colours only in the middle of the photo', () => {
    const rgb = new Uint8ClampedArray(224 * 224 * 3); // black edges, white middle
    for (let y = 44; y < 180; y++) for (let x = 44; x < 180; x++) rgb.fill(255, (y * 224 + x) * 3, (y * 224 + x) * 3 + 3);
    const p = middlePalette(rgb);
    expect(p[63]).toBe(1);
    expect(p[0]).toBe(0);
  });
});
