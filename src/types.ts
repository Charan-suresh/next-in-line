import type { PetLook } from './lib/twinModel';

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
  /** Set once the photo model has read the pet's photo. */
  look?: PetLook;
  avatarAccent: string;
  avatarCoat: string;
  photoUrl?: string;
  /** Photos on the listing, when known. */
  photoCount?: number;
  /** 1 short, 2 medium, 3 long. */
  fur?: number;
  /** Grown-up size, 1 small to 4 extra large. */
  size?: number;
  /** Pets this rescuer has listed: 0 only this one, 1 up to 9, 2 up to 50, 3 more. */
  rescuerListings?: number;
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

export interface TwinMatch {
  pet: ShelterPet;
  /** Only for ordering; higher is closer. */
  score: number;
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
