import type { ColorFeatureVector, ShelterPet, Species } from '../types';

/** What a rescuer types in. This is what gets saved and packed into a link. */
export interface Listing {
  id: string;
  name: string;
  species: Species;
  /** Empty for a mixed or local pet. */
  breed: string;
  ageMonths: number;
  gender: 'male' | 'female';
  colour: string;
  state: string;
  rescuer: string;
  story: string;
  vaccinated: boolean;
  dewormed: boolean;
  sterilized: boolean;
  health: ShelterPet['healthStatus'];
  feeRm: number;
  /** The day the wait began, as YYYY-MM-DD, so a page keeps counting. */
  since: string;
  photoCount: number;
  needs: { label: string; amountRm: number; goal: number }[];
  /** Optional answers, coded as in ShelterPet. */
  fur?: number;
  size?: number;
  rescuerListings?: number;
}

export const COLOURS = ['Black', 'Brown', 'Golden', 'Yellow', 'Cream', 'Gray', 'White'];
export const STATES = [
  'Johor', 'Kedah', 'Kelantan', 'Kuala Lumpur', 'Labuan', 'Melaka', 'Negeri Sembilan', 'Pahang',
  'Penang', 'Perak', 'Perlis', 'Putrajaya', 'Sabah', 'Sarawak', 'Selangor', 'Terengganu',
];
export const LIMITS = { name: 24, breed: 40, rescuer: 40, story: 800, need: 32, needs: 3, amount: 500, goal: 50, fee: 5000, age: 300, photos: 30 };

export const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const DAY = 86_400_000;
const dayNumber = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / DAY;

export const daysSince = (iso: string, today = new Date()) =>
  Math.max(0, dayNumber(isoDay(today)) - dayNumber(iso));

/**
 * Links can be edited by anyone, so nothing in one is trusted: every field is
 * checked, trimmed or refused before it reaches a page.
 */
export function parseListing(raw: unknown): Listing | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const text = (v: unknown, max: number) =>
    typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
  const whole = (v: unknown, min: number, max: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : null;
  const oneOf = <T extends string>(v: unknown, options: readonly T[]) =>
    options.find((o) => o === v) ?? null;

  const id = typeof r.id === 'string' && /^own-[a-z0-9]{6,12}$/.test(r.id) ? r.id : null;
  const name = text(r.name, LIMITS.name);
  const rescuer = text(r.rescuer, LIMITS.rescuer);
  const story = text(r.story, LIMITS.story);
  const species = oneOf(r.species, ['dog', 'cat'] as const);
  const gender = oneOf(r.gender, ['male', 'female'] as const);
  const colour = oneOf(r.colour, COLOURS);
  const state = oneOf(r.state, STATES);
  const health = oneOf(r.health, ['healthy', 'minor_injury', 'special_needs'] as const);
  const ageMonths = whole(r.ageMonths, 0, LIMITS.age);
  const feeRm = whole(r.feeRm, 0, LIMITS.fee);
  const photoCount = whole(r.photoCount, 1, LIMITS.photos);
  const since =
    typeof r.since === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.since) && r.since >= '1990-01-01' && Number.isFinite(dayNumber(r.since))
      ? r.since
      : null;
  const needs = (Array.isArray(r.needs) ? r.needs : []).slice(0, LIMITS.needs).flatMap((n) => {
    const label = text(n?.label, LIMITS.need);
    const amountRm = whole(n?.amountRm, 1, LIMITS.amount);
    const goal = whole(n?.goal, 1, LIMITS.goal);
    return label && amountRm && goal ? [{ label, amountRm, goal }] : [];
  });

  const optional: Pick<Listing, 'fur' | 'size' | 'rescuerListings'> = {};
  for (const [key, min, max] of [['fur', 1, 3], ['size', 1, 4], ['rescuerListings', 0, 3]] as const) {
    const v = whole(r[key], min, max);
    if (v !== null) optional[key] = v;
  }

  if (
    !id || !name || !rescuer || !story || !species || !gender || !colour || !state || !health ||
    ageMonths === null || feeRm === null || photoCount === null || !since || !needs.length
  ) {
    return null;
  }
  return {
    id, name, species, breed: text(r.breed, LIMITS.breed), ageMonths, gender, colour, state, rescuer,
    story, vaccinated: r.vaccinated === true, dewormed: r.dewormed === true,
    sterilized: r.sterilized === true, health, feeRm, since, photoCount, needs, ...optional,
  };
}

/** A listing in the shape the rest of the site and the models use. */
export function toPet(l: Listing, photoUrl: string, features: ColorFeatureVector, today?: Date): ShelterPet {
  return {
    id: l.id,
    name: l.name,
    species: l.species,
    breed: l.breed || 'Mixed breed',
    ageMonths: l.ageMonths,
    gender: l.gender,
    colorLabel: l.colour,
    state: l.state,
    shelterName: l.rescuer,
    rescuerType: 'individual',
    story: l.story,
    vaccinated: l.vaccinated,
    dewormed: l.dewormed,
    sterilized: l.sterilized,
    healthStatus: l.health,
    adoptionFeeRm: l.feeRm,
    daysWaiting: daysSince(l.since, today),
    historicalAdoptionSpeed: 4,
    pawpularityFlags: {
      subjectFocus: true, eyes: true, face: true, near: true, action: false, accessory: false,
      group: false, collage: false, human: false, occlusion: false, info: false, blur: false,
    },
    features,
    avatarAccent: '#0c7a5c',
    avatarCoat: '#0c7a5c',
    photoUrl,
    photoCount: l.photoCount,
    fur: l.fur,
    size: l.size,
    rescuerListings: l.rescuerListings,
    milestones: l.needs.map((n, i) => ({
      id: `need${i + 1}`,
      label: n.label,
      amountRm: n.amountRm,
      amountUsd: Number((n.amountRm / 4.45).toFixed(2)),
      fundedCount: 0,
      goalCount: n.goal,
    })),
  };
}

const photoType = (b: Uint8Array) =>
  b[0] === 0xff && b[1] === 0xd8
    ? 'image/jpeg'
    : String.fromCharCode(...b.slice(0, 4), ...b.slice(8, 12)) === 'RIFFWEBP'
      ? 'image/webp'
      : null;

const toBase64 = (bytes: Uint8Array) => {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
};

/** Two bytes of text length, the listing as JSON, then the photo; URL-safe base64. */
export function packLink(listing: Listing, photo: Uint8Array): string {
  const json = new TextEncoder().encode(JSON.stringify(listing));
  const all = new Uint8Array(2 + json.length + photo.length);
  all[0] = json.length >> 8;
  all[1] = json.length & 255;
  all.set(json, 2);
  all.set(photo, 2 + json.length);
  return toBase64(all).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

/** Null when the link is cut short, edited into nonsense or not ours. */
export function unpackLink(code: string): { listing: Listing; photoUrl: string } | null {
  if (code.length > 200_000) return null;
  try {
    const all = Uint8Array.from(atob(code.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
    const end = 2 + ((all[0] << 8) | all[1]);
    const listing = parseListing(JSON.parse(new TextDecoder().decode(all.slice(2, end))));
    const photo = all.slice(end);
    const type = photoType(photo);
    return listing && type ? { listing, photoUrl: `data:${type};base64,${toBase64(photo)}` } : null;
  } catch {
    return null;
  }
}
