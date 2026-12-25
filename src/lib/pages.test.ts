import { describe, expect, it } from 'vitest';
import { pageOf } from './pages';

describe('pageOf', () => {
  it('keeps links from before the split working', () => {
    expect(['rescuers', 'add', 'listing', 'embed'].map(pageOf)).toEqual(Array(4).fill('rescuers'));
    expect(['evidence', 'costs'].map(pageOf)).toEqual(['evidence', 'evidence']);
    expect(['', 'twin', 'help', 'waiting', 'play'].map(pageOf)).toEqual(Array(5).fill('home'));
  });

  it('leaves the skip link on the page it was used on', () => {
    expect(pageOf('main')).toBeNull();
  });
});
