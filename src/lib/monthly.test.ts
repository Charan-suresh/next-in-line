import { describe, expect, it } from 'vitest';
import { addMonths, monthlyFeeRm, parsePledges, type Pledge, progress } from './monthly';

const pledge: Pledge = { petId: 'a', petName: 'Mochi', amountRm: 20, started: '2026-12-31', skipped: 0 };

describe('monthly gifts', () => {
  it('keeps to the last day of short months without drifting', () => {
    expect([1, 2, 3].map((n) => addMonths('2026-12-31', n))).toEqual(['2027-01-31', '2027-02-28', '2027-03-31']);
  });

  it('adds one gift a month and names the next day', () => {
    expect(progress(pledge, '2026-12-31')).toMatchObject({ gifts: 1, total: 20, next: '2027-01-31' });
    expect(progress(pledge, '2027-01-30').gifts).toBe(1);
    expect(progress({ ...pledge, skipped: 2 }, '2026-12-31')).toMatchObject({ gifts: 3, total: 60, next: '2027-03-31' });
  });

  it('takes nothing after the pet is home', () => {
    const home: Pledge = { ...pledge, skipped: 1, ended: { on: '2027-01-31', why: 'home' } };
    expect(progress(home, '2028-06-01')).toMatchObject({ gifts: 2, total: 40, next: null });
  });

  it('counts the card fee and the repeat-billing fee on every gift', () => {
    expect(monthlyFeeRm(20)).toBe(1.74);
    expect(progress({ ...pledge, skipped: 1 }, '2026-12-31').reached).toBeCloseTo(36.52);
  });

  it('drops stored pledges that make no sense', () => {
    expect(parsePledges([pledge, null, { ...pledge, amountRm: -5 }, { ...pledge, started: 'soon' }, { ...pledge, skipped: 1e9 }])).toEqual([pledge]);
    expect(parsePledges('nope')).toEqual([]);
  });
});
