import type { FundingMilestone, ShelterPet } from '../types';

export type PaymentRail = 'stripe_my' | 'duitnow_qr';

/** Mid-December 2026. */
export const MYR_PER_USD = 4.18;
export const CARD_PRICE_RM = 9;

export const rm = (n: number) => `RM ${Number.isInteger(n) ? n : n.toFixed(2)}`;

/** Stripe Malaysia domestic cards and FPX: 3% + RM 1. DuitNow QR: 0.5%, Touch 'n Go's merchant rate from January 2027. */
export function gatewayFeeRm(amountRm: number, rail: PaymentRail): number {
  if (amountRm <= 0) return 0;
  const fee = rail === 'duitnow_qr' ? amountRm * 0.005 : amountRm * 0.03 + 1;
  return Number(fee.toFixed(2));
}

export interface Guess {
  /** People who give, out of 1,000 visitors. */
  givers: number;
  giftRm: number;
}

/**
 * The middle and high shares are M+R Benchmarks 2025: 1.1% of visitors give to
 * animal charities and 1.5% across all charities, neither of them Malaysian. The
 * low share, about half that, is our own caution for a site nobody knows yet.
 * Gifts stay inside the RM 10 to RM 50 The Sun reports for most donors to
 * Malaysian medical crowdfunding, and near what the care items here cost.
 */
export const INCOME = {
  low: { givers: 5, giftRm: 10 },
  middle: { givers: 11, giftRm: 20 },
  high: { givers: 15, giftRm: 35 },
} satisfies Record<string, Guess>;

export function income({ givers, giftRm }: Guess, rail: PaymentRail, hostingRm: number) {
  const total = givers * giftRm;
  const fees = givers * gatewayFeeRm(giftRm, rail);
  return { total, fees, reach: Math.max(0, total - fees - hostingRm) };
}

export function fundedCount(
  pet: ShelterPet,
  m: FundingMilestone,
  overrides: Record<string, number>,
): number {
  return Math.min(m.goalCount, m.fundedCount + (overrides[`${pet.id}:${m.id}`] ?? 0));
}
