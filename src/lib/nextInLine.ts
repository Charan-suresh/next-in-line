import type { ShelterPet } from '../types';
import { LIMITS } from './listing';
import { isUnderservedState } from './listingAlerts';
import { waitChance } from './waitModel';

export interface Next {
  pet: ShelterPet;
  /** False when the rescuer has nobody else waiting, so the pet is someone else's. */
  sameRescuer: boolean;
  /** True when routed across states to help an underserved Malaysian state (Melaka, Perak, Penang, etc.). */
  underservedFallback: boolean;
}

const rescuer = (p: ShelterPet) => p.shelterName.trim().toLowerCase();

/**
 * Who a family should meet once `home` is adopted: another pet from the same rescuer,
 * if there is one. Pets already past 100 days go first, longest first. When a solo
 * (1-pet) rescuer has nobody else waiting and no candidate is past 100 days, pets in
 * underserved states outside Selangor/KL get a slight boost before wait-model ordering.
 */
export function nextInLine(home: ShelterPet, waiting: ShelterPet[]): Next | null {
  const others = waiting.filter((p) => p.id !== home.id);
  const near = others.filter((p) => rescuer(p) === rescuer(home));
  const pool = near.length ? near : others;
  const late = (p: ShelterPet) => (p.daysWaiting > 100 ? p.daysWaiting : 0);
  const stateLift = (p: ShelterPet) => (!near.length && isUnderservedState(p.state) ? 0.08 : 0);
  const [pet] = pool
    .map((p) => ({ p, late: late(p), score: waitChance(p) + stateLift(p) }))
    .sort((a, b) => b.late - a.late || b.score - a.score)
    .map(({ p }) => p);
  return pet
    ? {
        pet,
        sameRescuer: near.length > 0,
        underservedFallback: near.length === 0 && isUnderservedState(pet.state),
      }
    : null;
}

/** A rescuer's own pets travel after `#`, a part browsers never send to a server. */
export const familyHash = (homeName: string, next: { code: string } | { id: string }) =>
  `#home=${encodeURIComponent(homeName)}&${'code' in next ? `pet=${next.code}` : `next=${next.id}`}`;

export interface FamilyLink {
  homeName: string;
  code?: string;
  nextId?: string;
}

/** Anyone can edit a link, so the name is trimmed and the rest is looked up or checked later. */
export function readFamilyHash(hash: string): FamilyLink | null {
  const found = /^#home=([^&]*)&(pet|next)=(.*)$/.exec(hash);
  if (!found) return null;
  try {
    const homeName = decodeURIComponent(found[1]).replace(/\s+/g, ' ').trim().slice(0, LIMITS.name);
    if (!homeName) return null;
    return found[2] === 'pet' ? { homeName, code: found[3] } : { homeName, nextId: found[3] };
  } catch {
    return null;
  }
}
