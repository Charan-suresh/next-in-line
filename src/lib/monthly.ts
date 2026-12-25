import { gatewayFeeRm } from './money';

/**
 * A monthly gift that ends when the pet is adopted. Nothing is charged: months
 * follow the real calendar, plus any the visitor skips to see what happens next.
 */
export interface Pledge {
  petId: string;
  petName: string;
  amountRm: number;
  /** The day of the first gift, yyyy-mm-dd. */
  started: string;
  /** Months skipped ahead in the demo. */
  skipped: number;
  /** Set once giving has ended, on that (possibly skipped-to) day. */
  ended?: { on: string; why: 'home' | 'stopped' };
  /** Everything after `#pet=`, for a pet that only exists in its link. */
  code?: string;
}

export const MONTHLY_AMOUNTS = [10, 20, 35];

/** Stripe Billing takes 0.7% on top of the card fee. FPX can't repeat payments. */
export const monthlyFeeRm = (amountRm: number) =>
  Number((gatewayFeeRm(amountRm, 'stripe_my') + amountRm * 0.007).toFixed(2));

const DAY = 86_400_000;
const parts = (iso: string) => iso.split('-').map(Number) as [number, number, number];
const utc = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
export const daysBetween = (from: string, to: string) => Math.round((utc(to) - utc(from)) / DAY);

/** The same day some months on, or the last day of a shorter month. */
export function addMonths(iso: string, months: number): string {
  const [y, m, d] = parts(iso);
  const last = new Date(Date.UTC(y, m + months, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
}

/** Where a pledge stands: gifts made so far, and the day of the next one. */
export function progress(p: Pledge, today: string) {
  const now = p.ended?.on ?? addMonths(today, p.skipped);
  let gifts = 1;
  while (addMonths(p.started, gifts) <= now) gifts++;
  const total = gifts * p.amountRm;
  return {
    now,
    gifts,
    total,
    reached: total - gifts * monthlyFeeRm(p.amountRm),
    next: p.ended ? null : addMonths(p.started, gifts),
  };
}

const isDay = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(utc(v));

/** Reads what was stored, dropping anything that isn't a sound pledge. */
export function parsePledges(raw: unknown): Pledge[] {
  return (Array.isArray(raw) ? raw : []).filter(
    (p): p is Pledge =>
      typeof p?.petId === 'string' && typeof p.petName === 'string' && MONTHLY_AMOUNTS.includes(p.amountRm) &&
      isDay(p.started) && Number.isInteger(p.skipped) && p.skipped >= 0 && p.skipped <= 240 &&
      (p.ended === undefined || (isDay(p.ended?.on) && ['home', 'stopped'].includes(p.ended.why))) &&
      (p.code === undefined || typeof p.code === 'string'),
  );
}
