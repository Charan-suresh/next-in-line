import { useState } from 'react';
import { Check, MessageCircle, Share2 } from 'lucide-react';
import type { ShelterPet } from '../types';
import { twinMessage, twinPath, whatsappUrl } from '../lib/share';

/** Opens WhatsApp with the twin's story and a link. The visitor's photo is never included. */
export function WhatsAppTwin({ mine, pet }: { mine: string | null; pet: ShelterPet }) {
  return (
    <a
      className="btn btn-line"
      href={whatsappUrl(twinMessage(mine, pet), window.location.origin + twinPath(pet.id))}
      target="_blank"
      rel="noopener"
    >
      <MessageCircle size={18} aria-hidden="true" /> Share on WhatsApp
    </a>
  );
}

/** A rescuer's page is a very long link, so it goes through the phone's own share sheet. */
export function SharePage({ name }: { name: string }) {
  const [said, setSaid] = useState('');
  async function share() {
    const url = window.location.href;
    try {
      if (typeof navigator.share === 'function') return await navigator.share({ title: `Help ${name}`, url });
      await navigator.clipboard.writeText(url);
      setSaid('Link copied');
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setSaid('Copy the address above');
    }
  }
  return (
    <button type="button" className="btn btn-line" onClick={() => void share()}>
      {said === 'Link copied' ? <Check size={18} aria-hidden="true" /> : <Share2 size={18} aria-hidden="true" />}
      <span role="status">{said || `Share ${name}`}</span>
    </button>
  );
}
