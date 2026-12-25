/** The site is one document with three pages, told apart by the section in the address. */
export type Page = 'home' | 'rescuers' | 'evidence';

const PAGE_OF: Record<string, Page> = {
  rescuers: 'rescuers',
  add: 'rescuers',
  listing: 'rescuers',
  embed: 'rescuers',
  evidence: 'evidence',
  costs: 'evidence',
};

export const TITLES: Record<Page, string> = {
  home: 'PawTwin: find your pet’s rescue twin',
  rescuers: 'For rescuers | PawTwin',
  evidence: 'Evidence and costs | PawTwin',
};

/** Which page holds a section. Null for `main`, the skip link, which must stay put. */
export function pageOf(section: string): Page | null {
  return section === 'main' ? null : (PAGE_OF[section] ?? 'home');
}
