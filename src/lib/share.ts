import type { ShelterPet } from '../types';

/** `/twin/<pet id>/` is a real page in the build, so chat apps can preview the pet. */
export const twinPath = (petId: string) => `/twin/${petId}/`;

/** The pet a friend's link is about, from the address. */
export const sharedPetId = (path: string) => /^\/twin\/([\w-]+)\/?(?:index\.html)?$/.exec(path)?.[1] ?? '';

/** `/home/<pet id>/` is what that pet's family is sent once they've adopted. */
export const homePath = (petId: string) => `/home/${petId}/`;
export const familyHomeId = (path: string) => /^\/home\/([\w-]+)\/?(?:index\.html)?$/.exec(path)?.[1] ?? '';

const waited = (pet: ShelterPet) => `${pet.daysWaiting} ${pet.daysWaiting === 1 ? 'day' : 'days'}`;

/** From the rescuer to the family. */
export const familyMessage = (home: ShelterPet, next: ShelterPet) =>
  `${home.name} is home! Thank you for adopting ${home.gender === 'male' ? 'him' : 'her'}. ${next.name} is next in line, after ${waited(next)} of waiting. Would you like to help?`;

/** From the family to their friends. */
export const nextMessage = (homeName: string, next: ShelterPet) =>
  `${homeName} is home, and ${next.name} is next in line, after ${waited(next)} of waiting. Can you help? (Example pets, not real listings.)`;

/** `mine` is the name on the visitor's photo; an uploaded one has none. */
export const twinMessage = (mine: string | null, pet: ShelterPet) =>
  `${mine ?? 'My pet'}’s rescue twin is ${pet.name}, who has waited ${pet.daysWaiting} days for a home. Who’s your pet’s twin? (${pet.name} is an example pet, not a real listing.)`;

/** Opens WhatsApp with the message written; the visitor picks who gets it. */
export const whatsappUrl = (message: string, link: string) =>
  `https://wa.me/?text=${encodeURIComponent(`${message}\n${link}`)}`;

export interface Preview { title: string; description: string; path: string; image: string }

export const HOME_PREVIEW: Preview = {
  title: 'Next in Line: one pet goes home, help the next',
  description: 'When a family adopts, they meet the pet who’s next and can pay for one real thing it needs.',
  path: '/',
  image: '/pets/shadow.jpg',
};
export const petPreview = (pet: ShelterPet): Preview => ({
  title: `${pet.name} has waited ${pet.daysWaiting} days for a home`,
  description: `Help ${pet.name}, or find your own pet’s rescue twin. An example with made-up rescues.`,
  path: twinPath(pet.id),
  image: pet.photoUrl!,
});

export const homePreview = (home: ShelterPet, next: ShelterPet): Preview => ({
  title: `${home.name} is home. ${next.name} is next.`,
  description: `${next.name} has waited ${waited(next)}. An example with made-up rescues.`,
  path: homePath(home.id),
  image: next.photoUrl!,
});

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** The tags chat apps read. They need full addresses, so no site address means no picture. */
export function previewTags(p: Preview, site = ''): string {
  const base = site.replace(/\/+$/, '');
  return [
    ['og:type', 'website'],
    ['og:site_name', 'Next in Line'],
    ['og:title', p.title],
    ['og:description', p.description],
    ...(base ? [['og:url', base + p.path], ['og:image', base + p.image]] : []),
  ].map(([name, value]) => `<meta property="${name}" content="${escape(value)}" />`).join('\n    ');
}
