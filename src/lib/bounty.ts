import bountyData from '../data/bountyResults.json';
import type { ShelterPet } from '../types';
import { waitChance } from './waitModel';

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
 * endorsed this demo; brands fund adopter starter vouchers from acquisition budgets).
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

export interface PetBounty {
  eligible: boolean;
  flaggedByModel: boolean;
  passed100Days: boolean;
  waitRisk: number;
  threshold: number;
  brand: BrandPartner | null;
  bountyRm: number;
  /** How much of the pet's upfront adoption fee this bounty waives down to RM 0 (BISSELL-style). */
  feeWaivedRm: number;
  /** Plainspoken summary of how this bounty fixes the rescuer's vet-recovery vs upfront-fee dilemma. */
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
 * Assigns a brand-funded Welcome Home Bounty when our Wait Model places a pet
 * in the top 20% risk tier (cutoff from the 14,993-pet unseen-rescuer backtest)
 * or when the pet has already crossed 100 days waiting.
 */
export function bountyForPet(pet: ShelterPet): PetBounty {
  const waitRisk = waitChance(pet);
  const flaggedByModel = waitRisk >= BOUNTY_THRESHOLD;
  const passed100Days = pet.daysWaiting >= 100;
  const eligible = flaggedByModel || passed100Days;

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
      reason: `Wait model puts ${pet.name} at ${Math.round(waitRisk * 100)}%, below the ${Math.round(BOUNTY_THRESHOLD * 100)}% bounty cutoff.`,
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
      ? `Drops adopter’s RM ${pet.adoptionFeeRm} fee to RM ${Math.max(0, pet.adoptionFeeRm - feeWaivedRm)} while reimbursing ${pet.shelterName} RM ${brand.bountyRm}.`
      : `Keeps adoption RM 0 upfront for the family while reimbursing ${pet.shelterName} RM ${brand.bountyRm} for vet & food costs.`;

  const reason = flaggedByModel
    ? `Wait model flags a ${Math.round(waitRisk * 100)}% chance of waiting past 100 days (top 20% cutoff: ${Math.round(BOUNTY_THRESHOLD * 100)}%).`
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
 * Checks an adoption-day bounty claim before releasing brand funds to a rescuer.
 * Requires two-party proof (rescuer handoff + adopter voucher redemption) plus
 * listing-age, velocity, and human-interaction checks.
 */
export function evaluateBountyClaim(claim: BountyClaimInput): BountyClaimVerdict {
  const checks: BountyCheckItem[] = [
    {
      id: 'voucher',
      label: 'Adopter redeemed starter voucher',
      passed: claim.adopterVoucherScanned,
      detail: claim.adopterVoucherScanned
        ? 'Adopter confirmed handover and claimed the starter voucher.'
        : 'Waiting for the new family to redeem their voucher before payout.',
    },
    {
      id: 'duplicate',
      label: 'Single payout per listing',
      passed: !claim.alreadyClaimed,
      detail: claim.alreadyClaimed
        ? 'A bounty has already been paid for this pet.'
        : 'No prior bounty paid on this listing.',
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
      label: 'Rescuer weekly claim pace',
      passed: claim.rescuerClaimsLast7Days < 3,
      detail:
        claim.rescuerClaimsLast7Days < 3
          ? `${claim.rescuerClaimsLast7Days} other claims in the past 7 days.`
          : `${claim.rescuerClaimsLast7Days} claims in 7 days — flagged for manual review.`,
    },
    {
      id: 'human',
      label: 'Human confirmation cadence',
      passed: claim.claimSeconds >= 4 && claim.pointerMoved,
      detail:
        claim.claimSeconds >= 4 && claim.pointerMoved
          ? `Confirmed naturally in ${claim.claimSeconds}s.`
          : 'Submitted in under 4s with no pointer movement — looks scripted.',
    },
  ];

  const hardBlock =
    claim.alreadyClaimed ||
    claim.listingAgeDays < 3 ||
    claim.claimSeconds < 4 ||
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
      summary: `Payout blocked (${failed.join(', ')}). RM 0 released.`,
    };
  }

  if (needsHold) {
    return {
      status: 'held',
      payoutRm: 0,
      riskScore,
      checks,
      summary: !claim.adopterVoucherScanned
        ? `Payout held until the new family redeems their starter voucher.`
        : `Payout held for quick review (${claim.rescuerClaimsLast7Days} claims in 7 days).`,
    };
  }

  return {
    status: 'released',
    payoutRm: Math.max(0, claim.bountyRm),
    riskScore: 0.05,
    checks,
    summary: `All 5 checks passed. RM ${claim.bountyRm} Welcome Home Bounty released to rescuer.`,
  };
}

export interface BountyBudgetInput {
  monthlyAdoptions: number;
  bountyCoveragePct: number;
  voucherClaimRatePct: number;
  avgBountyRm: number;
}

/**
 * Estimates monthly platform-wide brand bounty payouts.
 * Baseline ~412 adoptions/month comes from PetFinder.my's ~89,000 adoptions over 18 years.
 * Payouts settle via direct bank transfer / DuitNow (0.5% transfer estimate).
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
  const transferFeesRm = Number((grossRm * 0.005).toFixed(2));
  const reachRm = Math.max(0, grossRm - transferFeesRm);
  return { fundedAdoptions, grossRm, transferFeesRm, reachRm };
}
