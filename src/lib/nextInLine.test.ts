import { describe, expect, it } from 'vitest';
import { SHELTER_PETS } from '../data/shelterPets';
import { familyHash, nextInLine, readFamilyHash } from './nextInLine';
import { waitChance } from './waitModel';

const named = (n: string) => SHELTER_PETS.find((p) => p.name === n)!;
const nextAfter = (n: string) => nextInLine(named(n), SHELTER_PETS)!;

describe('nextInLine', () => {
  it('stays with the same rescuer when someone is waiting there', () => {
    expect(nextAfter('Kopi')).toMatchObject({ pet: { name: 'Shadow' }, sameRescuer: true });
    expect(nextAfter('Milo')).toMatchObject({ pet: { name: 'Nori' }, sameRescuer: true });
  });

  it('goes to the longest wait anywhere when the rescuer has nobody else', () => {
    expect(nextAfter('Mochi')).toMatchObject({ pet: { name: 'Shadow' }, sameRescuer: false });
  });

  it('lets the wait model choose between pets who have not reached 100 days', () => {
    const base = { ...named('Kopi'), daysWaiting: 10 };
    const pup = { ...base, id: 'pup', ageMonths: 2, daysWaiting: 30 };
    const old = { ...base, id: 'old', ageMonths: 96 };
    const [likely, other] = waitChance(old) > waitChance(pup) ? [old, pup] : [pup, old];
    expect(nextInLine(named('Shadow'), [other, likely])!.pet.id).toBe(likely.id);
  });

  it('never offers the pet who just went home', () => {
    expect(nextInLine(named('Kopi'), [named('Kopi')])).toBeNull();
  });
});

describe('family links', () => {
  it('survive the trip, whatever the name', () => {
    expect(readFamilyHash(familyHash('Si & Tam #1', { code: 'abc=' }))).toEqual({ homeName: 'Si & Tam #1', code: 'abc=' });
    expect(readFamilyHash(familyHash('Kopi', { id: 'my-dog-003' }))).toEqual({ homeName: 'Kopi', nextId: 'my-dog-003' });
  });

  it('refuse broken ones', () => {
    expect(['', '#home=Kopi', '#home=&pet=a', '#home=%E0%A4%A&pet=a', '#pet=a'].map(readFamilyHash)).toEqual(Array(5).fill(null));
  });
});
