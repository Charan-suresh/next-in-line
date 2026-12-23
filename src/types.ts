export type Species = 'dog' | 'cat';

export interface PawpularityFlags {
  subjectFocus: boolean;
  eyes: boolean;
  face: boolean;
  near: boolean;
  action: boolean;
  accessory: boolean;
  group: boolean;
  collage: boolean;
  human: boolean;
  occlusion: boolean;
  info: boolean;
  blur: boolean;
}

export interface ColorFeatureVector {
  warmth: number; // -1 cool .. 1 warm
  brightness: number; // 0 .. 1
  contrast: number; // 0 .. 1
  saturation: number; // 0 .. 1
  redMean: number; // 0 .. 1
  greenMean: number; // 0 .. 1
  blueMean: number; // 0 .. 1
  sharpness: number; // 0 .. 1
}

export interface FundingMilestone {
  id: string;
  label: string;
  amountRm: number;
  amountUsd: number;
  fundedCount: number;
  goalCount: number;
}

export interface ShelterPet {
  id: string;
  name: string;
  species: Species;
  breed: string;
  ageMonths: number;
  gender: 'male' | 'female';
  colorLabel: string;
  state: string;
  shelterName: string;
  rescuerType: 'shelter' | 'individual';
  story: string;
  vaccinated: boolean;
  dewormed: boolean;
  sterilized: boolean;
  healthStatus: 'healthy' | 'minor_injury' | 'special_needs';
  adoptionFeeRm: number;
  daysWaiting: number;
  historicalAdoptionSpeed: 0 | 1 | 2 | 3 | 4;
  pawpularityFlags: PawpularityFlags;
  features: ColorFeatureVector;
  avatarAccent: string;
  avatarCoat: string;
  photoUrl?: string;
  /** Photos on the listing, when known. */
  photoCount?: number;
  milestones: FundingMilestone[];
}

export interface CoachingTip {
  key: keyof PawpularityFlags | 'lighting' | 'contrast';
  label: string;
  impact: '+12' | '+8' | '+6' | '+5' | 'good';
  message: string;
  passed: boolean;
}

export interface PhotoAnalysis {
  pawpularityScore: number;
  grade: 'S' | 'A' | 'B' | 'C';
  features: ColorFeatureVector;
  estimatedFlags: PawpularityFlags;
  tips: CoachingTip[];
  modelVersion: string;
}

export interface LongStayRisk {
  probabilityOver100Days: number; // 0 .. 1
  predictedSpeedBucket: 0 | 1 | 2 | 3 | 4;
  riskTier: 'critical' | 'elevated' | 'moderate' | 'low';
  estimatedMonthlyCostRm: number;
  estimatedMonthlyCostUsd: number;
  reasons: string[];
}

export interface TwinMatch {
  pet: ShelterPet;
  visualSimilarity: number; // 0 .. 1
  urgencyBoost: number; // 0 .. 0.25
  combinedScore: number; // 0 .. 1
  longStayRisk: LongStayRisk;
}

export interface InteractionSample {
  timestampMs: number;
  choice: 'left' | 'right';
  pointerMoved: boolean;
}

export interface BotCheckResult {
  trustScore: number; // 0 .. 1
  verdict: 'verified_human' | 'review' | 'flagged_bot';
  sponsorEligible: boolean;
  signals: {
    medianIntervalMs: number;
    intervalCv: number;
    alternationRate: number;
    pointerMoveRate: number;
  };
  reasons: string[];
}
