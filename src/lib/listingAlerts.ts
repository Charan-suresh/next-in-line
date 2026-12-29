import insights from '../data/listingInsights.json';
import type { ShelterPet } from '../types';

export interface ListingAlert {
  id: 'fee_trap' | 'generic_name' | 'chinese_only' | 'underserved_state';
  title: string;
  detail: string;
  action: string;
}

export const LISTING_INSIGHTS = insights;

const GENERIC_NAME = /^(?:no name|unnamed|puppy|kitten|puppies|kittens|dog|cat|\d+)$/i;
const HAS_CHINESE = /[\u4e00-\u9fff]/;
const HAS_LATIN_WORDS = /[a-z]{3,}/i;

/** States where >33% of historical PetFinder.my listings waited past 100 days (vs 24.7% in Selangor). */
const UNDERSERVED_STATES = new Set([
  'melaka',
  'negeri sembilan',
  'penang',
  'perak',
  'ipoh',
  'kedah',
  'terengganu',
  'kelantan',
  'sabah',
  'sarawak',
]);

export function isUnderservedState(state: string): boolean {
  return UNDERSERVED_STATES.has(state.trim().toLowerCase());
}

export interface DraftDiagnosticInput {
  name: string;
  species: 'dog' | 'cat';
  mixed: boolean;
  ageMonths: number;
  feeRm: number;
  state: string;
  story: string;
}

const pct = (n: number) => `${Math.round(n * 100)}%`;

/**
 * Surfaces honest, data-backed listing alerts derived from PetFinder.my's
 * 14,993 historical listings (observational patterns, not guaranteed causes).
 */
export function listingAlerts(input: DraftDiagnosticInput): ListingAlert[] {
  const alerts: ListingAlert[] = [];
  const name = input.name.trim();
  const story = input.story.trim();

  // 1. Adoption Fee association on local mixed dogs or cats >= 3 months
  if (input.feeRm > 0 && input.feeRm <= 150 && input.ageMonths >= 3) {
    if (input.species === 'dog' && input.mixed) {
      const { localDogsFree, localDogsFee51To150 } = insights.feeTrap;
      alerts.push({
        id: 'fee_trap',
        title: `Upfront RM ${input.feeRm} fee is associated with longer waits`,
        detail: `In 2017–2019 PetFinder.my data, local mixed dogs 3+ months old listed at RM 51–150 (${localDogsFee51To150.n} listings, ${localDogsFee51To150.rescuers} rescuers) waited >100 days ${pct(localDogsFee51To150.longWaitShare)} of the time vs ${pct(localDogsFree.longWaitShare)} at RM 0 (${localDogsFree.n} listings, ${localDogsFree.rescuers} rescuers). Observational — rescuer type may confound this.`,
        action: 'Consider RM 0 upfront with a Care Pack or Welcome Bounty covering vet costs instead.',
      });
    } else if (input.species === 'cat') {
      const { catsFree, catsFee51To150 } = insights.feeTrap;
      alerts.push({
        id: 'fee_trap',
        title: `Upfront RM ${input.feeRm} fee is associated with slower cat adoptions`,
        detail: `In 2017–2019 PetFinder.my data, cats 3+ months old at RM 51–150 (${catsFee51To150.n} listings, ${catsFee51To150.rescuers} rescuers) waited >100 days ${pct(catsFee51To150.longWaitShare)} of the time vs ${pct(catsFree.longWaitShare)} at RM 0 (${catsFree.n} listings, ${catsFree.rescuers} rescuers).`,
        action: 'Consider RM 0 upfront with a Care Pack or Welcome Bounty helping cover spay/vaccines.',
      });
    }
  }

  // 2. Missing or generic name
  if (name.length > 0 && GENERIC_NAME.test(name)) {
    const { genericOrMissingName } = insights.visibilityTraps;
    alerts.push({
      id: 'generic_name',
      title: `Give them a real name instead of “${name}”`,
      detail: `Unnamed or generic listings (${genericOrMissingName.n} listings, ${genericOrMissingName.rescuers} rescuers) were associated with ${pct(genericOrMissingName.longWaitShare)} >100-day waits vs ${pct(genericOrMissingName.otherLongWaitShare)} for named pets.`,
      action: 'Pick a short, memorable name — adopters remember “Kopi” faster than “Puppy”.',
    });
  }

  // 3. Chinese-only description reach alert
  if (story.length > 0 && HAS_CHINESE.test(story) && !HAS_LATIN_WORDS.test(story)) {
    const { chineseText } = insights.visibilityTraps;
    alerts.push({
      id: 'chinese_only',
      title: 'Add a 1-line English or BM summary for wider reach',
      detail: `Listings with Chinese text (${chineseText.n} listings, ${chineseText.rescuers} rescuers) were associated with ${pct(chineseText.longWaitShare)} >100-day waits vs ${pct(chineseText.otherLongWaitShare)} overall (observational pattern).`,
      action: 'Keep your Chinese story, and add two short English or Bahasa Malaysia lines on temperament and vaccination.',
    });
  }

  // 4. Underserved state outside Selangor / KL
  if (isUnderservedState(input.state)) {
    const match = insights.byState.find((s) => s.state.toLowerCase() === input.state.trim().toLowerCase());
    alerts.push({
      id: 'underserved_state',
      title: `${input.state} listings wait longer than Klang Valley`,
      detail: match
        ? `In 2017–2019 PetFinder.my data, ${pct(match.longWaitShare)} of ${match.state} listings (${match.listings} pets, ${match.rescuers} rescuers) waited >100 days vs 25% in Selangor.`
        : `Listings outside Selangor/KL face smaller local adopter pools and higher 100-day wait rates.`,
      action: 'Share your zero-server page nationally so Klang Valley sponsors and Welcome Bounties can help.',
    });
  }

  return alerts;
}

export function alertsForPet(pet: ShelterPet): ListingAlert[] {
  return listingAlerts({
    name: pet.name,
    species: pet.species,
    mixed: /mix|local|telomian|domestic/i.test(pet.breed),
    ageMonths: pet.ageMonths,
    feeRm: pet.adoptionFeeRm,
    state: pet.state,
    story: pet.story,
  });
}
