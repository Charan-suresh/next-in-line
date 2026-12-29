import bountyData from '../data/bountyResults.json';
import type { ShelterPet } from '../types';
import { photosOn, waitChance } from './waitModel';

export interface BrandPartner {
  id: 'kibblecare' | 'pawsvet' | 'furshield';
  name: string;
  category: string;
  bountyRm: number;
  voucherLabel: string;
  voucherValueRm: number;
  codePrefix: string;
}

/**
 * Invented Malaysian pet-brand partners for this demonstration (no real company
 * has signed on). In production, payouts settle as vet/food care credits (not
 * cash to personal accounts) via PetFinder.my or a partnered Malaysian NGO.
 */
export const BRAND_PARTNERS: Record<BrandPartner['id'], BrandPartner> = {
  pawsvet: {
    id: 'pawsvet',
    name: 'PawsVet Clinic',
    category: 'Mock vet partner',
    bountyRm: 90,
    voucherLabel: 'Free Day-1 checkup & deworm voucher',
    voucherValueRm: 65,
    codePrefix: 'PV',
  },
  kibblecare: {
    id: 'kibblecare',
    name: 'KibbleCare MY',
    category: 'Mock pet food brand',
    bountyRm: 80,
    voucherLabel: 'Free 2 kg starter kibble voucher',
    voucherValueRm: 55,
    codePrefix: 'KC',
  },
  furshield: {
    id: 'furshield',
    name: 'FurShield MY',
    category: 'Mock pet care cover',
    bountyRm: 70,
    voucherLabel: '1st month basic vet cover voucher',
    voucherValueRm: 45,
    codePrefix: 'FS',
  },
};

export const BOUNTY_THRESHOLD = bountyData.threshold;
export const BOUNTY_BACKTEST = bountyData;

/** Fixed neutral story/effort defaults so rescuers can never game bounty eligibility by degrading a listing. */
const NEUTRAL_STORY =
  'Rescued local pet currently waiting for a safe, permanent home in Malaysia. Friendly with caregivers and ready to meet potential adopters.';

export interface PetBounty {
  eligible: boolean;
  flaggedByModel: boolean;
  passed100Days: boolean;
  waitRisk: number;
  threshold: number;
  brand: BrandPartner | null;
  bountyRm: number;
  /** How much of the pet's upfront adoption fee this bounty can offset down to RM 0. */
  feeWaivedRm: number;
  /** Plainspoken summary of how this care-credit reimbursement helps the rescuer. */
  feeSummary: string;
  voucherCode: string | null;
  reason: string;
}

function makeVoucherCode(prefix: string, pet: ShelterPet): string {
  const cleanName = pet.name.replace(/[^a-z0-9]/gi, '').slice(0, 4).toUpperCase() || 'PET';
  const tail = pet.id.replace(/[^0-9]/g, '').slice(-2).padStart(2, '0');
  return `${prefix}-${cleanName}-${tail}`;
}

/**
 * Computes non-gameable wait risk strictly from intrinsic pet, health, state,
 * and rescuer traits — neutralizing controllable listing-effort fields
 * (photoCount, story length, adoptionFeeRm, and cover-photo quality) so
 * deleting photos or writing a bad listing can never raise bounty eligibility.
 */
export function nonGameableWaitRisk(pet: ShelterPet): number {
  const neutralized: ShelterPet = {
    ...pet,
    adoptionFeeRm: 0,
    story: NEUTRAL_STORY,
    photoCount: 3,
    look: undefined,
  };
  return waitChance(neutralized, { photoCount: 3, longStory: false });
}

/**
 * Assigns a brand-funded Welcome Home Bounty (vet/food care credit) when the
 * non-gameable Wait Model places a pet in the top 20% risk tier (cutoff from
 * our 14,993-pet unseen-rescuer backtest) or when the pet has crossed 100 days.
 * Listings with 0 photos are excluded so rescuers cannot withhold photos to qualify.
 */
export function bountyForPet(pet: ShelterPet): PetBounty {
  const waitRisk = nonGameableWaitRisk(pet);
  const hasPhoto = photosOn(pet) >= 1;
  const flaggedByModel = hasPhoto && waitRisk >= BOUNTY_THRESHOLD;
  const passed100Days = hasPhoto && pet.daysWaiting >= 100;
  const eligible = flaggedByModel || passed100Days;

  if (!hasPhoto) {
    return {
      eligible: false,
      flaggedByModel: false,
      passed100Days: false,
      waitRisk,
      threshold: BOUNTY_THRESHOLD,
      brand: null,
      bountyRm: 0,
      feeWaivedRm: 0,
      feeSummary: '',
      voucherCode: null,
      reason: 'Add at least 1 photo to qualify — listings without photos are excluded to prevent gaming.',
    };
  }

  if (!eligible) {
    return {
      eligible: false,
      flaggedByModel,
      passed100Days,
      waitRisk,
      threshold: BOUNTY_THRESHOLD,
      brand: null,
      bountyRm: 0,
      feeWaivedRm: 0,
      feeSummary: '',
      voucherCode: null,
      reason: `Non-gameable wait risk is ${Math.round(waitRisk * 100)}%, below the ${Math.round(BOUNTY_THRESHOLD * 100)}% top-20% cutoff.`,
    };
  }

  const brand =
    pet.healthStatus !== 'healthy' || !pet.vaccinated
      ? BRAND_PARTNERS.pawsvet
      : pet.species === 'dog'
        ? BRAND_PARTNERS.kibblecare
        : BRAND_PARTNERS.furshield;

  const feeWaivedRm = pet.adoptionFeeRm > 0 ? Math.min(pet.adoptionFeeRm, brand.bountyRm) : 0;
  const feeSummary =
    feeWaivedRm > 0
      ? `Offsets RM ${feeWaivedRm} of the upfront fee while crediting ${pet.shelterName} RM ${brand.bountyRm} in vet/food care credit.`
      : `Reimburses ${pet.shelterName} RM ${brand.bountyRm} in vet/food care credit (not cash) while adoption stays RM 0 upfront.`;

  const reason = flaggedByModel
    ? `Non-gameable wait risk is ${Math.round(waitRisk * 100)}% (top-20% cutoff: ${Math.round(BOUNTY_THRESHOLD * 100)}%; photo count, story & fee excluded).`
    : `${pet.name} has already waited ${pet.daysWaiting} days, past the 100-day mark.`;

  return {
    eligible: true,
    flaggedByModel,
    passed100Days,
    waitRisk,
    threshold: BOUNTY_THRESHOLD,
    brand,
    bountyRm: brand.bountyRm,
    feeWaivedRm,
    feeSummary,
    voucherCode: makeVoucherCode(brand.codePrefix, pet),
    reason,
  };
}

export interface BountyClaimInput {
  bountyRm: number;
  adopterVoucherScanned: boolean;
  alreadyClaimed: boolean;
  listingAgeDays: number;
  rescuerClaimsLast7Days: number;
  claimSeconds: number;
  pointerMoved: boolean;
}

export interface BountyCheckItem {
  id: 'voucher' | 'duplicate' | 'age' | 'velocity' | 'human';
  label: string;
  passed: boolean;
  detail: string;
}

export interface BountyClaimVerdict {
  status: 'released' | 'held' | 'blocked';
  payoutRm: number;
  riskScore: number;
  checks: BountyCheckItem[];
  summary: string;
}

/**
 * Prototype fraud-resistance gate for an adoption-day bounty claim.
 * Note: Client-side checks can be bypassed in a browser and cannot by themselves
 * stop friend-collusion; production requires server-side enforcement, clinic/retail
 * redemption with adopter phone/IC check, and annual caps per unverified rescuer.
 */
export function evaluateBountyClaim(claim: BountyClaimInput): BountyClaimVerdict {
  const checks: BountyCheckItem[] = [
    {
      id: 'voucher',
      label: 'Adopter redeemed starter voucher (simulated in demo)',
      passed: claim.adopterVoucherScanned,
      detail: claim.adopterVoucherScanned
        ? 'Adopter voucher redemption recorded (in production: verified at clinic/retailer).'
        : 'Held until the adopter redeems their starter voucher.',
    },
    {
      id: 'duplicate',
      label: 'Single care credit per listing',
      passed: !claim.alreadyClaimed,
      detail: claim.alreadyClaimed
        ? 'A care credit was already claimed for this pet.'
        : 'No prior claim recorded on this listing.',
    },
    {
      id: 'age',
      label: 'Listing age (at least 3 days)',
      passed: claim.listingAgeDays >= 3,
      detail:
        claim.listingAgeDays >= 3
          ? `Listed for ${claim.listingAgeDays} days before adoption.`
          : `Listed only ${claim.listingAgeDays} ${claim.listingAgeDays === 1 ? 'day' : 'days'} ago — too fast to qualify.`,
    },
    {
      id: 'velocity',
      label: 'Rescuer claim cap (<3 per 7 days; 2/yr unverified)',
      passed: claim.rescuerClaimsLast7Days < 3,
      detail:
        claim.rescuerClaimsLast7Days < 3
          ? `${claim.rescuerClaimsLast7Days} other claims in the past 7 days.`
          : `${claim.rescuerClaimsLast7Days} claims in 7 days — held for manual review.`,
    },
    {
      id: 'human',
      label: 'Live interaction check (≥2s & pointer/touch)',
      passed: claim.claimSeconds >= 2 && claim.pointerMoved,
      detail:
        claim.claimSeconds >= 2 && claim.pointerMoved
          ? `Confirmed naturally after ${claim.claimSeconds}s with pointer/touch input.`
          : `Submitted in ${claim.claimSeconds}s with ${claim.pointerMoved ? 'pointer input' : 'no pointer/touch input'} — looks scripted.`,
    },
  ];

  const hardBlock =
    claim.alreadyClaimed ||
    claim.listingAgeDays < 3 ||
    claim.claimSeconds < 2 ||
    !claim.pointerMoved;
  const needsHold = !hardBlock && (!claim.adopterVoucherScanned || claim.rescuerClaimsLast7Days >= 3);

  const failedCount = checks.filter((c) => !c.passed).length;
  const riskScore = Number(Math.min(1, failedCount * 0.28 + (hardBlock ? 0.35 : 0)).toFixed(2));

  if (hardBlock) {
    const failed = checks.filter((c) => !c.passed).map((c) => c.label.toLowerCase());
    return {
      status: 'blocked',
      payoutRm: 0,
      riskScore,
      checks,
      summary: `Credit blocked (${failed.join(', ')}). RM 0 released.`,
    };
  }

  if (needsHold) {
    return {
      status: 'held',
      payoutRm: 0,
      riskScore,
      checks,
      summary: !claim.adopterVoucherScanned
        ? `Credit held until the adopter redeems their starter voucher.`
        : `Credit held for review (${claim.rescuerClaimsLast7Days} claims in 7 days).`,
    };
  }

  return {
    status: 'released',
    payoutRm: Math.max(0, claim.bountyRm),
    riskScore: 0.05,
    checks,
    summary: `All 5 checks passed. RM ${claim.bountyRm} care credit released (demo).`,
  };
}

export interface BountyBudgetInput {
  monthlyAdoptions: number;
  bountyCoveragePct: number;
  voucherClaimRatePct: number;
  avgBountyRm: number;
}

/**
 * Estimates monthly platform-wide brand care-credit payouts.
 * Baseline ~412 adoptions/month comes from PetFinder.my's ~89,000 adoptions over 18 years.
 * Coverage bounds (13%–37%, midpoint 25%) are derived directly from the top-20% backtest.
 * Bank/DuitNow transfers and direct clinic care-credit settlements carry RM 0 merchant MDR.
 */
export function bountyEconomics({
  monthlyAdoptions,
  bountyCoveragePct,
  voucherClaimRatePct,
  avgBountyRm,
}: BountyBudgetInput) {
  const fundedAdoptions = Math.round(
    monthlyAdoptions * (bountyCoveragePct / 100) * (voucherClaimRatePct / 100),
  );
  const grossRm = fundedAdoptions * avgBountyRm;
  const transferFeesRm = 0;
  const reachRm = grossRm;
  return { fundedAdoptions, grossRm, transferFeesRm, reachRm };
}
