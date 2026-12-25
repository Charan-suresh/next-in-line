import trainedWeights from '../data/trainedWeights.json';
import pair from '../data/twinPair.json';
import { lookScore, type PetLook } from './twinModel';
import { waitChance } from './waitModel';
import type {
  CoachingTip,
  ColorFeatureVector,
  PawpularityFlags,
  PhotoAnalysis,
  ShelterPet,
  Species,
  TwinMatch,
} from '../types';

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export interface RawImageLike {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/**
 * Extracts lightweight, privacy-preserving visual descriptors directly in the browser.
 * No image bytes ever leave the user's device.
 */
export function extractImageFeatures(image: RawImageLike): ColorFeatureVector {
  const { width, height, data } = image;
  const pixelCount = Math.max(1, width * height);

  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let lumSum = 0;
  let lumSqSum = 0;
  let satSum = 0;
  let edgeSum = 0;
  let edgeCount = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const r = data[idx] / 255;
      const g = data[idx + 1] / 255;
      const b = data[idx + 2] / 255;

      rSum += r;
      gSum += g;
      bSum += b;

      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      lumSum += lum;
      lumSqSum += lum * lum;

      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      satSum += maxC > 0 ? (maxC - minC) / maxC : 0;

      if (x + 1 < width) {
        const rightIdx = idx + 4;
        const rLum =
          (0.2126 * data[rightIdx] +
            0.7152 * data[rightIdx + 1] +
            0.0722 * data[rightIdx + 2]) /
          255;
        edgeSum += Math.abs(lum - rLum);
        edgeCount++;
      }
      if (y + 1 < height) {
        const downIdx = idx + width * 4;
        const dLum =
          (0.2126 * data[downIdx] +
            0.7152 * data[downIdx + 1] +
            0.0722 * data[downIdx + 2]) /
          255;
        edgeSum += Math.abs(lum - dLum);
        edgeCount++;
      }
    }
  }

  const redMean = rSum / pixelCount;
  const greenMean = gSum / pixelCount;
  const blueMean = bSum / pixelCount;
  const brightness = lumSum / pixelCount;
  const variance = Math.max(0, lumSqSum / pixelCount - brightness * brightness);
  const contrast = clamp(Math.sqrt(variance) * 2.5, 0, 1);
  const saturation = clamp(satSum / pixelCount, 0, 1);
  const warmth = clamp((redMean - blueMean) * 1.6, -1, 1);
  const meanEdge = edgeCount > 0 ? edgeSum / edgeCount : 0;
  const sharpness = clamp(meanEdge * 10.5, 0, 1);

  return {
    warmth: Number(warmth.toFixed(3)),
    brightness: Number(brightness.toFixed(3)),
    contrast: Number(contrast.toFixed(3)),
    saturation: Number(saturation.toFixed(3)),
    redMean: Number(redMean.toFixed(3)),
    greenMean: Number(greenMean.toFixed(3)),
    blueMean: Number(blueMean.toFixed(3)),
    sharpness: Number(sharpness.toFixed(3)),
  };
}

/**
 * Estimates Pawpularity (0-100) and composition flags using calibrated linear weights.
 * Structured to accept exported Ridge/ONNX weights from the companion Kaggle Notebook.
 */
export function analyzePhoto(features: ColorFeatureVector): PhotoAnalysis {
  const wellLit = features.brightness >= 0.35 && features.brightness <= 0.82;
  const crisp = features.sharpness >= 0.25;
  const balancedContrast = features.contrast >= 0.36;
  const clearSubject = features.contrast >= 0.34 && features.sharpness >= 0.22;

  const estimatedFlags: PawpularityFlags = {
    subjectFocus: clearSubject,
    eyes: crisp && wellLit,
    face: clearSubject,
    near: features.contrast >= 0.48,
    action: features.sharpness >= 0.45 && features.saturation >= 0.38,
    accessory: features.saturation >= 0.52,
    group: false,
    collage: false,
    human: false,
    occlusion: features.brightness < 0.2,
    info: false,
    blur: !crisp,
  };

  // Real Ridge regression intercept & coefficients trained on 9,912 Pawpularity rows,
  // combined with a visual-quality adjustment (sharpness/exposure/contrast).
  const paw = trainedWeights.pawpularity;
  let metaScore = paw.intercept;
  (Object.keys(paw.coefficients) as Array<keyof PawpularityFlags>).forEach((key) => {
    if (estimatedFlags[key]) {
      metaScore += paw.coefficients[key];
    }
  });

  const brightnessScore = 1 - Math.abs(features.brightness - 0.56) / 0.56;
  const visualLift =
    brightnessScore * 18 +
    features.sharpness * 26 +
    features.contrast * 18 +
    features.saturation * 10 -
    8;

  const pawpularityScore = Math.round(clamp(metaScore + visualLift, 1, 100));
  const grade: PhotoAnalysis['grade'] =
    pawpularityScore >= 82
      ? 'S'
      : pawpularityScore >= 68
        ? 'A'
        : pawpularityScore >= 52
          ? 'B'
          : 'C';

  const tips: CoachingTip[] = [
    {
      key: 'blur',
      label: 'Focus',
      impact: estimatedFlags.blur ? '+12' : 'good',
      message: estimatedFlags.blur
        ? 'A little soft. Tap your pet’s eyes to lock focus before you shoot.'
        : 'In focus. Fur and eyes read clearly.',
      passed: !estimatedFlags.blur,
    },
    {
      key: 'lighting',
      label: 'Light',
      impact: wellLit ? 'good' : '+8',
      message: wellLit
        ? 'Well exposed. Coat detail is easy to see.'
        : features.brightness < 0.35
          ? 'A bit dark. Try next to a window, or outside in soft shade.'
          : 'A bit bright. Lower the exposure to keep fur texture.',
      passed: wellLit,
    },
    {
      key: 'contrast',
      label: 'Background',
      impact: balancedContrast ? 'good' : '+6',
      message: balancedContrast
        ? 'Your pet stands out from the background.'
        : 'Your pet blends in. Try a plain blanket or grass behind them.',
      passed: balancedContrast,
    },
    {
      key: 'near',
      label: 'Distance',
      impact: estimatedFlags.near ? 'good' : '+5',
      message: estimatedFlags.near
        ? 'Close enough to fill the frame.'
        : 'Step one pace closer and shoot at eye level.',
      passed: estimatedFlags.near,
    },
  ];

  return {
    pawpularityScore,
    grade,
    features,
    estimatedFlags,
    tips,
    modelVersion: `${paw.model} + visual-lift (n=${paw.datasetRows})`,
  };
}

/**
 * Colour similarity between two photos, 0..1. Uses distance rather than cosine:
 * these features are all positive, so cosine rated every pair above 0.9.
 */
export function colourSimilarity(a: ColorFeatureVector, b: ColorFeatureVector): number {
  const distance =
    ((a.warmth - b.warmth) * 1.5) ** 2 +
    (a.saturation - b.saturation) ** 2 +
    (a.brightness - b.brightness) ** 2 +
    0.5 * (a.contrast - b.contrast) ** 2;
  return Math.exp(-distance / 0.12);
}

/** The visitor's pet: its colours are known at once, its look once the photo model has run. */
export interface Seen {
  features: ColorFeatureVector;
  look?: PetLook | null;
}

/** The push toward long waits was tested on line-ups of 50. In a smaller one it can outvote the photo. */
const ENOUGH_TO_PUSH = 50;

/**
 * Every pet of that species (or all of them), closest twin first. Until the photo
 * model has read both photos, pets are compared by average colour instead.
 */
export function rankTwins(mine: Seen, species: Species | 'all', pets: ShelterPet[]): TwinMatch[] {
  const pool = pets.filter((p) => species === 'all' || p.species === species);
  const look = mine.look;
  const byLook = Boolean(look) && pool.every((p) => p.look);
  const push = pool.length >= ENOUGH_TO_PUSH ? pair.waitWeight : 0;
  return (pool.length ? pool : pets)
    .map((pet) => ({
      pet,
      score:
        byLook && look && pet.look
          ? lookScore(look, pet.look) + push * waitChance(pet)
          : colourSimilarity(mine.features, pet.features),
    }))
    .sort((a, b) => b.score - a.score);
}
