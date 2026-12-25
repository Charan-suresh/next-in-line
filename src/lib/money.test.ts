import { describe, expect, it } from 'vitest';
import { INCOME, income } from './money';

describe('income estimate', () => {
  it('takes card fees and hosting out of what people give', () => {
    const { total, fees, reach } = income({ givers: 10, giftRm: 20 }, 'stripe_my', 15);
    expect(total).toBe(200);
    expect(fees).toBeCloseTo(16); // 3% + RM 1 on each gift
    expect(reach).toBeCloseTo(169);
  });

  it('never promises rescuers less than nothing', () => {
    expect(income({ givers: 1, giftRm: 8 }, 'stripe_my', 15).reach).toBe(0);
  });

  it('keeps the three guesses in order', () => {
    const [low, middle, high] = [INCOME.low, INCOME.middle, INCOME.high].map((g) => income(g, 'stripe_my', 15.8).reach);
    expect(low).toBeGreaterThan(0);
    expect(middle).toBeGreaterThan(low);
    expect(high).toBeGreaterThan(middle);
  });
});
