import { describe, expect, it } from 'vitest';
import { SHELTER_PETS } from '../data/shelterPets';
import {
  analyzePhoto,
  extractImageFeatures,
  predictLongStayRisk,
  rankRescueTwins,
  simulateLongStayRisk,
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

describe('predictLongStayRisk', () => {
  it('assigns higher risk to senior special-needs pets than young healthy pets', () => {
    const senior = SHELTER_PETS.find((p) => p.id === 'my-dog-003')!;
    const young = SHELTER_PETS.find((p) => p.id === 'my-cat-004')!;

    const seniorRisk = predictLongStayRisk(senior);
    const youngRisk = predictLongStayRisk(young);

    expect(seniorRisk.probabilityOver100Days).toBeGreaterThan(
      youngRisk.probabilityOver100Days,
    );
    expect(seniorRisk.riskTier).toBe('critical');
    expect(seniorRisk.estimatedMonthlyCostRm).toBeGreaterThan(
      youngRisk.estimatedMonthlyCostRm,
    );
  });
});

describe('rankRescueTwins', () => {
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

    const matches = rankRescueTwins(gingerFeatures, 'cat', SHELTER_PETS);
    expect(matches.length).toBeGreaterThan(0);
    expect(matches.every((m) => m.pet.species === 'cat')).toBe(true);
    expect(matches[0].pet.name).toBe('Milo');
    expect(matches[0].combinedScore).toBeGreaterThanOrEqual(
      matches[matches.length - 1].combinedScore,
    );
  });
});

describe('twin colour matching', () => {
  const byName = (name: string) => SHELTER_PETS.find((p) => p.name === name)!;
  const twinOf = (name: string) =>
    rankRescueTwins(
      byName(name).features,
      'all',
      SHELTER_PETS.filter((p) => p.name !== name),
    )[0].pet.name;

  it('pairs warm coats with warm coats and dark with dark', () => {
    expect(['Kopi', 'Teh Tarik']).toContain(twinOf('Milo'));
    expect(['Milo', 'Teh Tarik']).toContain(twinOf('Kopi'));
    expect(['Nori', 'Mochi']).toContain(twinOf('Shadow'));
  });

  it('never lets urgency outrank a clear colour mismatch', () => {
    const ranked = rankRescueTwins(byName('Milo').features, 'all', SHELTER_PETS);
    const rank = (n: string) => ranked.findIndex((m) => m.pet.name === n);
    expect(rank('Kopi')).toBeLessThan(rank('Shadow'));
  });
});

describe('simulateLongStayRisk', () => {
  it('lowers predicted long-stay risk when a rescuer adds photos and fixes blur', () => {
    const shadow = SHELTER_PETS.find((p) => p.id === 'my-dog-003')!;
    const baseline = simulateLongStayRisk(shadow, {
      photoCount: 1,
      fixBlur: false,
      storyWordBoost: false,
    });
    const upgraded = simulateLongStayRisk(shadow, {
      photoCount: 7,
      fixBlur: true,
      storyWordBoost: true,
    });
    expect(upgraded.probabilityOver100Days).toBeLessThan(
      baseline.probabilityOver100Days,
    );
  });
});
