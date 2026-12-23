import { describe, expect, it } from 'vitest';
import { SHELTER_PETS } from '../data/shelterPets';
import model from '../data/waitTrees.json';
import checks from './fixtures/waitChecks.json';
import { runTrees, waitAnswers, waitChance } from './waitModel';

describe('wait model', () => {
  it('gives the same answers here as it did in training, skipped questions included', () => {
    expect(checks.some((c) => c.x.includes(null))).toBe(true);
    for (const { x, p } of checks) expect(runTrees(x.map((v) => v ?? NaN))).toBeCloseTo(p, 5);
  });

  it('answers every question the model asks', () => {
    for (const pet of SHELTER_PETS) {
      const a = waitAnswers(pet);
      for (const f of model.features) expect(a).toHaveProperty(f);
      expect(['black', 'brown', 'golden', 'yellow', 'cream', 'gray', 'white'].reduce((s, c) => s + a[c], 0)).toBe(1);
      expect(waitChance(pet)).toBeGreaterThan(0);
      expect(waitChance(pet)).toBeLessThan(1);
    }
  });

  it('expects small rescuers to wait longer than shelters', () => {
    for (const pet of SHELTER_PETS) {
      expect(waitChance({ ...pet, rescuerListings: 0 })).toBeGreaterThan(waitChance({ ...pet, rescuerListings: 3 }));
    }
  });

  it('never expects a longer wait from more photos or a longer story', () => {
    for (const pet of SHELTER_PETS) {
      const by = [0, 1, 3, 7, 15].map((photoCount) => waitChance(pet, { photoCount }));
      expect(by).toEqual([...by].sort((a, b) => b - a));
      expect(waitChance(pet, { longStory: true })).toBeLessThanOrEqual(waitChance(pet));
    }
  });
});
