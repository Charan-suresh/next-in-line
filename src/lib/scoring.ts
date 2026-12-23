import trainedWeights from '../data/trainedWeights.json';
import type {
  CoachingTip,
  ColorFeatureVector,
  LongStayRisk,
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
 * The trained model's estimate as if the pet had just been listed. Leaves out the
 * hand-set bump for pets already past 90 days, so the number shown to visitors is
 * the logistic regression from the notebook and nothing else.
 */
export function riskAtListing(pet: ShelterPet, overrides: ProfileUpgradeOverrides = {}): number {
  return simulateLongStayRisk({ ...pet, daysWaiting: 0 }, overrides).probabilityOver100Days;
}

/** The demo pets have no photo count, so assume one if blurry and three if not. */
export const photosOn = (pet: ShelterPet) => pet.photoCount ?? (pet.pawpularityFlags.blur ? 1 : 3);

/**
 * Predicts long-stay (>100 days) financial burden risk for a shelter pet using
 * standardized Logistic Regression weights trained on 14,993 PetFinder.my profiles.
 */
export function predictLongStayRisk(pet: ShelterPet): LongStayRisk {
  const ls = trainedWeights.longStayRisk;
  const ageClipped = Math.min(240, Math.max(0, pet.ageMonths));
  const isMixedDog =
    pet.species === 'dog' && /mix|local|telomian/i.test(pet.breed) ? 1 : 0;
  const isBlackCoat = /black|charcoal|obsidian/i.test(pet.colorLabel) ? 1 : 0;
  const rawFeatures = [
    pet.species === 'dog' ? 1 : 0,
    isMixedDog,
    isBlackCoat,
    ageClipped,
    Math.log1p(ageClipped),
    pet.ageMonths >= 60 ? 1 : 0,
    pet.sterilized ? 0 : 1,
    pet.vaccinated ? 0 : 1,
    pet.dewormed ? 0 : 1,
    pet.healthStatus !== 'healthy' ? 1 : 0,
    pet.adoptionFeeRm === 0 ? 1 : 0,
    photosOn(pet),
    Math.log1p(pet.story.length),
  ];

  let logit = ls.intercept;
  ls.features.forEach((featName, i) => {
    const z = (rawFeatures[i] - ls.scalerMean[i]) / ls.scalerStd[i];
    logit += z * ls.coefficients[featName as keyof typeof ls.coefficients];
  });

  // Gentle operational recency lift for pets already waiting >90 days in care
  if (pet.daysWaiting > 90) {
    logit += 0.35;
  }

  const reasons: string[] = [];
  if (pet.ageMonths >= 60) {
    reasons.push('Five years or older');
  } else if (pet.ageMonths >= 24) {
    reasons.push('Adult, not a puppy or kitten');
  }
  if (!pet.dewormed) {
    reasons.push('Not dewormed yet');
  }
  if (pet.healthStatus === 'special_needs') {
    reasons.push('Needs ongoing medical care');
  } else if (pet.healthStatus === 'minor_injury') {
    reasons.push('Still healing from an injury');
  }
  if (pet.pawpularityFlags.blur || !pet.pawpularityFlags.eyes) {
    reasons.push('Listing photo is blurry');
  }
  if (pet.daysWaiting > 90) {
    reasons.push(`Already waiting ${pet.daysWaiting} days`);
  }

  const probability = clamp(1 / (1 + Math.exp(-logit)), 0.05, 0.96);

  const predictedSpeedBucket: LongStayRisk['predictedSpeedBucket'] =
    probability >= 0.45
      ? 4
      : probability >= 0.35
        ? 3
        : probability >= 0.25
          ? 2
          : probability >= 0.16
            ? 1
            : 0;

  const riskTier: LongStayRisk['riskTier'] =
    probability >= 0.45
      ? 'critical'
      : probability >= 0.32
        ? 'elevated'
        : probability >= 0.22
          ? 'moderate'
          : 'low';

  const baseMonthlyRm = pet.species === 'dog' ? 140 : 95;
  const healthAddonRm =
    pet.healthStatus === 'special_needs'
      ? 120
      : pet.healthStatus === 'minor_injury'
        ? 70
        : 0;
  const vetAddonRm = (!pet.sterilized ? 45 : 0) + (!pet.vaccinated ? 30 : 0);
  const estimatedMonthlyCostRm = baseMonthlyRm + healthAddonRm + vetAddonRm;
  const estimatedMonthlyCostUsd = Number((estimatedMonthlyCostRm / 4.45).toFixed(2));

  return {
    probabilityOver100Days: Number(probability.toFixed(3)),
    predictedSpeedBucket,
    riskTier,
    estimatedMonthlyCostRm,
    estimatedMonthlyCostUsd,
    reasons: reasons.slice(0, 3),
  };
}

export interface ProfileUpgradeOverrides {
  photoCount?: number;
  fixBlur?: boolean;
  storyWordBoost?: boolean;
}

/**
 * Computes live "What-If" Long-Stay (>100d) risk using the exact 13-feature
 * trained Logistic model so rescuers can see how adding photos, fixing blur,
 * or enriching descriptions lowers wait risk & projected shelter care costs.
 */
export function simulateLongStayRisk(
  pet: ShelterPet,
  overrides: ProfileUpgradeOverrides,
): LongStayRisk {
  const ls = trainedWeights.longStayRisk;
  const ageClipped = Math.min(240, Math.max(0, pet.ageMonths));
  const isMixedDog =
    pet.species === 'dog' && /mix|local|telomian/i.test(pet.breed) ? 1 : 0;
  const isBlackCoat = /black|charcoal|obsidian/i.test(pet.colorLabel) ? 1 : 0;
  const photoAmt = Math.min(
    30,
    Math.max(0, overrides.photoCount ?? photosOn(pet)),
  );
  const storyLen = overrides.storyWordBoost
    ? Math.max(pet.story.length * 3, 420)
    : pet.story.length;

  const rawFeatures = [
    pet.species === 'dog' ? 1 : 0,
    isMixedDog,
    isBlackCoat,
    ageClipped,
    Math.log1p(ageClipped),
    pet.ageMonths >= 60 ? 1 : 0,
    pet.sterilized ? 0 : 1,
    pet.vaccinated ? 0 : 1,
    pet.dewormed ? 0 : 1,
    pet.healthStatus !== 'healthy' ? 1 : 0,
    pet.adoptionFeeRm === 0 ? 1 : 0,
    photoAmt,
    Math.log1p(storyLen),
  ];

  let logit = ls.intercept;
  ls.features.forEach((featName, i) => {
    const z = (rawFeatures[i] - ls.scalerMean[i]) / ls.scalerStd[i];
    logit += z * ls.coefficients[featName as keyof typeof ls.coefficients];
  });

  if (pet.daysWaiting > 90) {
    logit += 0.35;
  }
  if (overrides.fixBlur && pet.pawpularityFlags.blur) {
    logit -= 0.14;
  }

  const probability = clamp(1 / (1 + Math.exp(-logit)), 0.05, 0.96);
  const base = predictLongStayRisk(pet);
  return {
    ...base,
    probabilityOver100Days: Number(probability.toFixed(3)),
    riskTier:
      probability >= 0.45
        ? 'critical'
        : probability >= 0.32
          ? 'elevated'
          : probability >= 0.22
            ? 'moderate'
            : 'low',
  };
}

/**
 * Colour similarity between two photos, 0..1. Uses distance rather than cosine:
 * these features are all positive, so cosine rated every pair above 0.9 and the
 * urgency nudge ended up choosing the twin on its own.
 */
export function colourSimilarity(a: ColorFeatureVector, b: ColorFeatureVector): number {
  const distance =
    ((a.warmth - b.warmth) * 1.5) ** 2 +
    (a.saturation - b.saturation) ** 2 +
    (a.brightness - b.brightness) ** 2 +
    0.5 * (a.contrast - b.contrast) ** 2;
  return Math.exp(-distance / 0.12);
}

/**
 * Matches a user's pet photo to the most visually similar shelter "Rescue Twin",
 * adding a bounded urgency boost for high-risk long-stay pets.
 */
export function rankRescueTwins(
  userFeatures: ColorFeatureVector,
  preferredSpecies: Species | 'all',
  pets: ShelterPet[],
): TwinMatch[] {
  const pool =
    preferredSpecies === 'all'
      ? pets
      : pets.filter((pet) => pet.species === preferredSpecies);

  const candidates = pool.length > 0 ? pool : pets;

  return candidates
    .map((pet) => {
      const visualSimilarity = Number(
        colourSimilarity(userFeatures, pet.features).toFixed(3),
      );
      const longStayRisk = predictLongStayRisk(pet);
      const urgencyBoost = Number((longStayRisk.probabilityOver100Days * 0.14).toFixed(3));
      const combinedScore = Number(
        clamp(visualSimilarity * 0.86 + urgencyBoost, 0, 1).toFixed(3),
      );
      return {
        pet,
        visualSimilarity,
        urgencyBoost,
        combinedScore,
        longStayRisk,
      };
    })
    .sort((a, b) => b.combinedScore - a.combinedScore);
}
