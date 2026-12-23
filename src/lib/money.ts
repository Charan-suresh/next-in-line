import type { FundingMilestone, ShelterPet } from '../types';

export type PaymentRail = 'stripe_my' | 'duitnow_qr';

export const MYR_PER_USD = 4.45;
export const CARD_PRICE_RM = 9;

export const rm = (n: number) => `RM ${Number.isInteger(n) ? n : n.toFixed(2)}`;

/** Stripe Malaysia domestic cards and FPX: 3% + RM 1. DuitNow QR: 0.5%. */
export function gatewayFeeRm(amountRm: number, rail: PaymentRail): number {
  if (amountRm <= 0) return 0;
  const fee = rail === 'duitnow_qr' ? amountRm * 0.005 : amountRm * 0.03 + 1;
  return Number(fee.toFixed(2));
}

export function fundedCount(
  pet: ShelterPet,
  m: FundingMilestone,
  overrides: Record<string, number>,
): number {
  return Math.min(m.goalCount, m.fundedCount + (overrides[`${pet.id}:${m.id}`] ?? 0));
}
