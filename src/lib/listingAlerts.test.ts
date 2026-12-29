import { describe, expect, it } from 'vitest';
import { isUnderservedState, listingAlerts } from './listingAlerts';

describe('listingAlerts', () => {
  it('flags the adoption fee trap on local mixed dogs >= 3 months', () => {
    const alerts = listingAlerts({
      name: 'Kopi',
      species: 'dog',
      mixed: true,
      ageMonths: 14,
      feeRm: 100,
      state: 'Selangor',
      story: 'Friendly local dog looking for a quiet home.',
    });
    expect(alerts.map((a) => a.id)).toContain('fee_trap');
  });

  it('does not flag fee trap when upfront fee is RM 0', () => {
    const alerts = listingAlerts({
      name: 'Kopi',
      species: 'dog',
      mixed: true,
      ageMonths: 14,
      feeRm: 0,
      state: 'Selangor',
      story: 'Friendly local dog looking for a quiet home.',
    });
    expect(alerts).toHaveLength(0);
  });

  it('flags generic names, Chinese-only text, and underserved states', () => {
    const alerts = listingAlerts({
      name: 'Puppy',
      species: 'dog',
      mixed: true,
      ageMonths: 8,
      feeRm: 0,
      state: 'Melaka',
      story: '可爱的小狗，已打疫苗，寻找有爱心的家庭。',
    });
    const ids = alerts.map((a) => a.id);
    expect(ids).toContain('generic_name');
    expect(ids).toContain('chinese_only');
    expect(ids).toContain('underserved_state');
  });

  it('clears Chinese-only alert once English or BM lines are added', () => {
    const alerts = listingAlerts({
      name: 'Boba',
      species: 'cat',
      mixed: true,
      ageMonths: 10,
      feeRm: 0,
      state: 'Selangor',
      story: '可爱的小猫。Vaccinated and gentle indoor cat looking for a loving home.',
    });
    expect(alerts.map((a) => a.id)).not.toContain('chinese_only');
  });

  it('identifies underserved states outside Selangor/KL', () => {
    expect(isUnderservedState('Melaka')).toBe(true);
    expect(isUnderservedState('Ipoh')).toBe(true);
    expect(isUnderservedState('Penang')).toBe(true);
    expect(isUnderservedState('Selangor')).toBe(false);
    expect(isUnderservedState('Kuala Lumpur')).toBe(false);
  });
});
