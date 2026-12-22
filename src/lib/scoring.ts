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
      label: 'Sharp Focus',
      impact: estimatedFlags.blur ? '+12' : 'good',
      message: estimatedFlags.blur
        ? 'Slight motion blur detected — tap your pet’s eyes to lock focus before shooting.'
        : 'Crisp focus detected. Clear eyes boost adoption page views significantly.',
      passed: !estimatedFlags.blur,
    },
    {
      key: 'lighting',
      label: 'Natural Lighting',
      impact: wellLit ? 'good' : '+8',
      message: wellLit
        ? 'Balanced exposure — your pet’s coat details read clearly.'
        : features.brightness < 0.35
          ? 'Photo looks a bit dark. Move near a window or shoot outdoors in soft shade.'
          : 'Slightly overexposed. Lower exposure slightly to keep fur texture rich.',
      passed: wellLit,
    },
    {
      key: 'contrast',
      label: 'Subject Separation',
      impact: balancedContrast ? 'good' : '+6',
      message: balancedContrast
        ? 'Good contrast between your pet and the background.'
        : 'Low background contrast. A plain blanket or green grass helps your pet pop.',
      passed: balancedContrast,
    },
    {
      key: 'near',
      label: 'Close-Up Framing',
      impact: estimatedFlags.near ? 'good' : '+5',
      message: estimatedFlags.near
        ? 'Strong close-up presence — great for mobile feed cards.'
        : 'Step one pace closer and shoot at eye level for stronger emotional connection.',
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
    pet.pawpularityFlags.blur ? 1 : 3,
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
    reasons.push('Senior pet (5+ yrs) waits significantly longer');
  } else if (pet.ageMonths >= 24) {
    reasons.push('Adult pet faces lower browse-to-adopt rate');
  }
  if (!pet.dewormed) {
    reasons.push('Deworming pending (+risk in trained model)');
  }
  if (pet.healthStatus === 'special_needs') {
    reasons.push('Special medical needs require steady funding');
  } else if (pet.healthStatus === 'minor_injury') {
    reasons.push('Healing injury delays adoption readiness');
  }
  if (pet.pawpularityFlags.blur || !pet.pawpularityFlags.eyes) {
    reasons.push('Blurry listing photo lowers appeal (-3.20 pts in Ridge model)');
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
  const basePhotoCount = pet.pawpularityFlags.blur ? 1 : 3;
  const photoAmt = Math.min(
    30,
    Math.max(0, overrides.photoCount ?? basePhotoCount),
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

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom === 0 ? 0 : clamp(dot / denom, 0, 1);
}

function toEmbedding(f: ColorFeatureVector): number[] {
  return [
    (f.warmth + 1) / 2,
    f.brightness,
    f.contrast,
    f.saturation,
    f.redMean,
    f.greenMean,
    f.blueMean,
  ];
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
  const userVec = toEmbedding(userFeatures);
  const pool =
    preferredSpecies === 'all'
      ? pets
      : pets.filter((pet) => pet.species === preferredSpecies);

  const candidates = pool.length > 0 ? pool : pets;

  return candidates
    .map((pet) => {
      const visualSimilarity = Number(
        cosineSimilarity(userVec, toEmbedding(pet.features)).toFixed(3),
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
