import { describe, expect, it } from 'vitest';
import { SHELTER_PETS } from '../data/shelterPets';
import { familyHomeId, familyMessage, homePath, petPreview, previewTags, sharedPetId, twinMessage, twinPath, whatsappUrl } from './share';

const pet = SHELTER_PETS[0];

describe('sharing', () => {
  it('puts the whole message and link into the WhatsApp address', () => {
    const url = new URL(whatsappUrl(twinMessage(null, pet), 'https://x.my/twin/a/'));
    expect(url.host).toBe('wa.me');
    expect(url.searchParams.get('text')).toBe(`${twinMessage(null, pet)}\nhttps://x.my/twin/a/`);
  });

  it('finds the pet in a friend’s link and nothing in other addresses', () => {
    expect(sharedPetId(twinPath(pet.id))).toBe(pet.id);
    expect(sharedPetId(`/twin/${pet.id}`)).toBe(pet.id);
    expect(['/', '/twin/', '/twin/a/b'].map(sharedPetId)).toEqual(['', '', '']);
  });

  it('finds the adopted pet in a family’s link', () => {
    expect(familyHomeId(homePath(pet.id))).toBe(pet.id);
    expect(['/', '/home/', `/twin/${pet.id}/`].map(familyHomeId)).toEqual(['', '', '']);
    expect(familyMessage(pet, SHELTER_PETS[2])).toContain('Kopi is home');
  });

  it('gives previews a full picture address, or none', () => {
    expect(previewTags(petPreview(pet), 'https://x.my/')).toContain(`content="https://x.my${pet.photoUrl}"`);
    expect(previewTags(petPreview(pet))).not.toContain('og:image');
    expect(previewTags({ ...petPreview(pet), title: '"><script>' })).not.toContain('<script>');
  });
});
