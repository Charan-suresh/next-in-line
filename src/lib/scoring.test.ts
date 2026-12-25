import { describe, expect, it } from 'vitest';
import { SHELTER_PETS } from '../data/shelterPets';
import {
  analyzePhoto,
  extractImageFeatures,
  rankTwins,
} from './scoring';

describe('extractImageFeatures', () => {
  it('computes warm, bright features for a warm solid image', () => {
    const width = 4;
    const height = 4;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 220;
      data[i + 1] = 150;
      data[i + 2] = 90;
      data[i + 3] = 255;
    }

    const f = extractImageFeatures({ width, height, data });
    expect(f.warmth).toBeGreaterThan(0.5);
    expect(f.brightness).toBeGreaterThan(0.5);
    expect(f.sharpness).toBe(0);
  });
});

describe('analyzePhoto', () => {
  it('rewards sharp, well-lit photos over dark blurry ones', () => {
    const sharpBright = analyzePhoto({
      warmth: 0.35,
      brightness: 0.58,
      contrast: 0.58,
      saturation: 0.45,
      redMean: 0.65,
      greenMean: 0.56,
      blueMean: 0.45,
      sharpness: 0.78,
    });
    const darkBlurry = analyzePhoto({
      warmth: -0.1,
      brightness: 0.16,
      contrast: 0.2,
      saturation: 0.15,
      redMean: 0.15,
      greenMean: 0.16,
      blueMean: 0.2,
      sharpness: 0.18,
    });

    expect(sharpBright.pawpularityScore).toBeGreaterThan(darkBlurry.pawpularityScore);
    expect(sharpBright.pawpularityScore).toBeLessThanOrEqual(100);
    expect(darkBlurry.pawpularityScore).toBeGreaterThanOrEqual(1);
    expect(darkBlurry.estimatedFlags.blur).toBe(true);
    expect(sharpBright.estimatedFlags.blur).toBe(false);
  });
});

describe('rankTwins', () => {
  it('respects species filtering and returns sorted matches', () => {
    const gingerFeatures = {
      warmth: 0.55,
      brightness: 0.63,
      contrast: 0.5,
      saturation: 0.55,
      redMean: 0.7,
      greenMean: 0.53,
      blueMean: 0.36,
      sharpness: 0.72,
    };

    const matches = rankTwins({ features: gingerFeatures }, 'cat', SHELTER_PETS);
    expect(matches.length).toBeGreaterThan(0);
    expect(matches.every((m) => m.pet.species === 'cat')).toBe(true);
    expect(matches[0].pet.name).toBe('Milo');
    expect(matches[0].score).toBeGreaterThanOrEqual(
      matches[matches.length - 1].score,
    );
  });
});

describe('twins by what the photo model sees', () => {
  const kopi = SHELTER_PETS.find((p) => p.name === 'Kopi')!;
  const others = SHELTER_PETS.filter((p) => p !== kopi);
  const first = (pets: typeof others) => rankTwins(kopi, 'all', pets)[0].pet.name;

  it('lets the photo decide among a few pets, and long waits count among many', () => {
    expect(first(others)).toBe('Teh Tarik');
    expect(first(Array.from({ length: 10 }, () => others).flat())).toBe('Shadow');
  });
});

describe('colour matching, before the photo model has run', () => {
  const byName = (name: string) => SHELTER_PETS.find((p) => p.name === name)!;
  const twinOf = (name: string) =>
    rankTwins(
      { features: byName(name).features },
      'all',
      SHELTER_PETS.filter((p) => p.name !== name),
    )[0].pet.name;

  it('pairs warm coats with warm coats and dark with dark', () => {
    expect(['Kopi', 'Teh Tarik']).toContain(twinOf('Milo'));
    expect(['Milo', 'Teh Tarik']).toContain(twinOf('Kopi'));
    expect(['Nori', 'Mochi']).toContain(twinOf('Shadow'));
  });

  it('puts a clear colour mismatch last', () => {
    const ranked = rankTwins({ features: byName('Milo').features }, 'all', SHELTER_PETS);
    const rank = (n: string) => ranked.findIndex((m) => m.pet.name === n);
    expect(rank('Kopi')).toBeLessThan(rank('Shadow'));
  });
});
