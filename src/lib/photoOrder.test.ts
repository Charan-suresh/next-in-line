import { describe, expect, it } from 'vitest';
import { byAppeal, tiedForLead } from './photoOrder';

const shot = (id: string, score: number, fault: string | null = null) => ({ id, score, fault });

describe('photo order', () => {
  it('puts the highest score first and keeps ties in the order added', () => {
    const photos = [shot('a', 30), shot('b', 52), shot('c', 30)];
    expect(byAppeal(photos).map((p) => p.id)).toEqual(['b', 'a', 'c']);
    expect(photos[0].id).toBe('a');
  });

  it('never puts a spoiled photo ahead of a sound one', () => {
    const photos = [shot('blurred', 90, 'blurry'), shot('sharp', 20), shot('dim', 40, 'dark')];
    expect(byAppeal(photos).map((p) => p.id)).toEqual(['sharp', 'blurred', 'dim']);
  });

  it('counts only sound photos too close to the best to call', () => {
    expect(tiedForLead([shot('a', 50), shot('b', 49), shot('c', 40)], 3)).toBe(2);
    expect(tiedForLead([shot('a', 50), shot('b', 47)], 3)).toBe(1);
    expect(tiedForLead([shot('a', 50), shot('b', 50, 'blurry')], 3)).toBe(1);
    expect(tiedForLead([shot('a', 50, 'dark')], 3)).toBe(0);
  });
});
