import { useEffect, useState } from 'react';
import type { ShelterPet } from '../types';
import { isoDay, type Listing, parseListing } from './listing';
import { addMonths, parsePledges, type Pledge, progress } from './monthly';
import { buildPet } from './petPhoto';

const GIFTS_KEY = 'pawtwin_demo_state_v1';
const MONTHLY_KEY = 'pawtwin_demo_monthly_v1';
const PETS_KEY = 'pawtwin_own_pets_v1';

function read(key: string): unknown {
  try {
    return JSON.parse(window.localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

/** False when private browsing or a full store refuses; the site still works. */
function write(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** Demo gifts, kept on this device. */
export function useGifts() {
  const [saved] = useState(() => (read(GIFTS_KEY) ?? {}) as Record<string, unknown>);
  const [funded, setFunded] = useState((saved.fundedOverrides ?? {}) as Record<string, number>);
  const [raised, setRaised] = useState(Number(saved.totalRaisedRm) || 0);
  const [meals, setMeals] = useState(Number(saved.verifiedMeals) || 0);
  useEffect(() => {
    write(GIFTS_KEY, { fundedOverrides: funded, totalRaisedRm: raised, verifiedMeals: meals });
  }, [funded, raised, meals]);

  function give(petId: string, needIds: string[], amountRm: number) {
    setFunded((prev) => {
      const next = { ...prev };
      for (const id of needIds) next[`${petId}:${id}`] = (next[`${petId}:${id}`] ?? 0) + 1;
      return next;
    });
    setRaised((r) => r + amountRm);
  }
  return { funded, raised, meals, give, addMeals: (n: number) => setMeals((m) => m + n) };
}

export const today = () => isoDay(new Date());

/** Demo monthly gifts, kept on this device. */
export function useMonthly() {
  const [pledges, setPledges] = useState(() => parsePledges(read(MONTHLY_KEY)));
  useEffect(() => {
    write(MONTHLY_KEY, pledges);
  }, [pledges]);
  const change = (petId: string, how: (p: Pledge) => Pledge) =>
    setPledges((all) => all.map((p) => (p.petId === petId && !p.ended ? how(p) : p)));
  return {
    pledges,
    total: pledges.reduce((sum, p) => sum + progress(p, today()).total, 0),
    start: (pet: ShelterPet, amountRm: number, code?: string) =>
      setPledges((all) => [
        { petId: pet.id, petName: pet.name, amountRm, started: today(), skipped: 0, ...(code && { code }) },
        ...all.filter((p) => p.petId !== pet.id),
      ]),
    skipMonth: (petId: string) => change(petId, (p) => ({ ...p, skipped: Math.min(240, p.skipped + 1) })),
    end: (petId: string, why: 'home' | 'stopped') =>
      change(petId, (p) => ({ ...p, ended: { on: addMonths(today(), p.skipped), why } })),
    clear: (petId: string) => setPledges((all) => all.filter((p) => p.petId !== petId)),
  };
}
export type Monthly = ReturnType<typeof useMonthly>;

export interface OwnPet {
  listing: Listing;
  /** The lead photo, as a data URL. */
  photo: string;
  /** Everything after `#pet=` in the pet's link. */
  code: string;
  pet: ShelterPet;
  /** Adopted: the family gets a link to whoever is next. */
  home?: boolean;
}

/** Pets the rescuer added on this device, newest first. */
export function useOwnPets() {
  const [own, setOwn] = useState<OwnPet[]>([]);
  const [kept, setKept] = useState(true);

  useEffect(() => {
    let gone = false;
    const rows = read(PETS_KEY);
    void Promise.all(
      (Array.isArray(rows) ? rows : []).map(async ({ listing: raw, photo, code, home }) => {
        const listing = parseListing(raw);
        if (!listing || typeof photo !== 'string' || typeof code !== 'string') return [];
        return buildPet(listing, photo).then((pet) => [{ listing, photo, code, pet, home: home === true }], () => []);
      }),
    ).then((found) => {
      if (!gone) setOwn((now) => (now.length ? now : found.flat()));
    });
    return () => {
      gone = true;
    };
  }, []);

  function change(next: OwnPet[]) {
    setOwn(next);
    setKept(write(PETS_KEY, next.map(({ listing, photo, code, home }) => ({ listing, photo, code, home }))));
  }
  return {
    own,
    /** False when the last change could not be stored for next time. */
    kept,
    save: (p: OwnPet) =>
      change(
        own.some((o) => o.listing.id === p.listing.id)
          ? own.map((o) => (o.listing.id === p.listing.id ? { ...p, home: o.home } : o))
          : [p, ...own],
      ),
    setHome: (id: string, home: boolean) =>
      change(own.map((o) => (o.listing.id === id ? { ...o, home } : o))),
    remove: (id: string) => change(own.filter((o) => o.listing.id !== id)),
  };
}
