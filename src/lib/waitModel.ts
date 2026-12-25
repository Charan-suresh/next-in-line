import form from '../data/waitTrees.json';
import withPhoto from '../data/waitPhotoTrees.json';
import type { ShelterPet } from '../types';
import { COLOURS, LIMITS } from './listing';

/** Leaf: [value]. Branch: [feature, threshold, if at or below, if above, side when unanswered]. */
type Node = number[];

export interface ListingChange {
  photoCount?: number;
  /** A story about three times as long. */
  longStory?: boolean;
}

/** The demo pets have no photo count, so assume one if blurry and three if not. */
export const photosOn = (pet: ShelterPet) => pet.photoCount ?? (pet.pawpularityFlags.blur ? 1 : 3);

/** Boosted trees from notebook/wait_model. NaN means the question was skipped. */
export function runTrees(trees: Node[][], x: number[]): number {
  let sum = 0;
  for (const nodes of trees) {
    let n = nodes[0];
    while (n.length > 1) {
      const v = x[n[0]];
      n = nodes[(Number.isNaN(v) ? n[4] === 1 : v <= n[1]) ? n[2] : n[3]];
    }
    sum += n[0];
  }
  return 1 / (1 + Math.exp(-sum));
}

/** The demo pets describe their coats in words; listings use one of COLOURS. */
const COAT: [RegExp, string][] = [
  [/obsidian|charcoal|black/i, 'Black'],
  [/cinnamon|brown/i, 'Brown'],
  [/ginger|caramel|gold/i, 'Golden'],
  [/yellow/i, 'Yellow'],
  [/white/i, 'White'],
  [/cream/i, 'Cream'],
  [/gr[ae]y|slate/i, 'Gray'],
];

/** The model's questions, answered from a listing. */
export function waitAnswers(pet: ShelterPet, change: ListingChange = {}): Record<string, number> {
  const words = pet.story.trim().split(/\s+/).length;
  const times = change.longStory ? 3 : 1;
  const coat = COAT.find(([words]) => words.test(pet.colorLabel))?.[1];
  return {
    dog: Number(pet.species === 'dog'),
    ageMonths: Math.min(240, pet.ageMonths),
    local: Number(/mix|local|telomian|domestic/i.test(pet.breed)),
    female: Number(pet.gender === 'female'),
    sterilized: Number(pet.sterilized),
    vaccinated: Number(pet.vaccinated),
    dewormed: Number(pet.dewormed),
    healthy: Number(pet.healthStatus === 'healthy'),
    feeRm: pet.adoptionFeeRm,
    photos: Math.min(30, change.photoCount ?? photosOn(pet)),
    storyChars: Math.min(LIMITS.story, pet.story.length * times),
    storyWords: Math.round(Math.min(words * times, (words / pet.story.length) * LIMITS.story)),
    selangor: Number(pet.state === 'Selangor'),
    kualaLumpur: Number(pet.state === 'Kuala Lumpur'),
    ...Object.fromEntries(COLOURS.map((c) => [c.toLowerCase(), Number(c === coat)])),
    pets: 1,
    fur: pet.fur ?? NaN,
    size: pet.size ?? NaN,
    rescuer: pet.rescuerListings ?? NaN,
  };
}

/**
 * Estimated chance of still waiting 100 days after the pet was first listed. Once
 * the photo has been read, a second set of trees takes over that uses it as well.
 */
export function waitChance(pet: ShelterPet, change?: ListingChange): number {
  const answers = waitAnswers(pet, change);
  const photoRisk = pet.look?.wait;
  const model = photoRisk === undefined || answers.photos === 0 ? form : withPhoto;
  return runTrees(model.trees, model.features.map((f) => (f === 'photoRisk' ? photoRisk! : answers[f])));
}
