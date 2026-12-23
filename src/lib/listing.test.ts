import { describe, expect, it } from 'vitest';
import { daysSince, type Listing, packLink, parseListing, toPet, unpackLink } from './listing';
import { waitChance } from './waitModel';

const listing: Listing = {
  id: 'own-abc123', name: 'Bubur 🐾', species: 'dog', breed: '', ageMonths: 18, gender: 'female',
  colour: 'Black', state: 'Perak', rescuer: 'Aunty Mei', story: 'Found by the market. Loves people.',
  vaccinated: true, dewormed: false, sterilized: false, health: 'healthy', feeRm: 0,
  since: '2026-11-01', photoCount: 3, needs: [{ label: 'A week of food', amountRm: 10, goal: 4 }],
};
const photo = new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 250]);
const features = {
  warmth: 0.1, brightness: 0.5, contrast: 0.4, saturation: 0.3,
  redMean: 0.5, greenMean: 0.4, blueMean: 0.4, sharpness: 0.2,
};

describe('pet links', () => {
  it('survives a round trip, emoji and all, in URL-safe characters', () => {
    const code = packLink(listing, photo);
    expect(code).toMatch(/^[\w-]+$/);
    const back = unpackLink(code)!;
    expect(back.listing).toEqual(listing);
    expect(back.photoUrl).toBe('data:image/jpeg;base64,/9j/AQL6');
  });

  it('refuses links that are cut short, empty or not a photo', () => {
    const code = packLink(listing, photo);
    for (const bad of ['', 'hello', '%%%', code.slice(0, 60), packLink(listing, new Uint8Array([60, 115, 118, 103]))]) {
      expect(unpackLink(bad)).toBeNull();
    }
  });
});

describe('parseListing', () => {
  it('refuses missing or invented values', () => {
    expect(parseListing(null)).toBeNull();
    for (const bad of [{ name: '  ' }, { species: 'fish' }, { state: 'Atlantis' }, { since: '2026-99-99' }, { needs: [] }, { id: 'my-dog-001' }, { ageMonths: NaN }]) {
      expect(parseListing({ ...listing, ...bad })).toBeNull();
    }
  });

  it('keeps optional answers and drops ones that make no sense', () => {
    expect(parseListing({ ...listing, fur: 2, size: 3, rescuerListings: 0 })).toEqual({ ...listing, fur: 2, size: 3, rescuerListings: 0 });
    expect(parseListing({ ...listing, fur: 'long', size: null })).toEqual(listing);
  });

  it('caps long text and large amounts', () => {
    const l = parseListing({
      ...listing,
      name: 'x'.repeat(500),
      needs: Array.from({ length: 9 }, () => ({ label: 'Food', amountRm: 1e9, goal: 1e9 })),
    })!;
    expect(l.name).toHaveLength(24);
    expect(l.needs).toHaveLength(3);
    expect(l.needs[0]).toEqual({ label: 'Food', amountRm: 500, goal: 50 });
  });
});

describe('toPet', () => {
  it('counts whole days and never goes below zero', () => {
    expect(daysSince('2026-11-01', new Date(2026, 11, 23, 1))).toBe(52);
    expect(daysSince('2027-01-01', new Date(2026, 11, 23))).toBe(0);
  });

  it('gives the wait model the real photo count, coat and breed', () => {
    const risk = (change: Partial<Listing>) => waitChance(toPet({ ...listing, ...change }, '', features));
    expect(risk({ photoCount: 8 })).toBeLessThan(risk({ photoCount: 1 }));
    expect(risk({ colour: 'White' })).toBeLessThan(risk({}));
    expect(risk({ breed: 'Poodle' })).toBeLessThan(risk({}));
    expect(waitChance(toPet(listing, '', features), { photoCount: 3 })).toBe(risk({}));
    expect(risk({ rescuerListings: 0 })).toBeGreaterThan(risk({ rescuerListings: 3 }));
  });
});
