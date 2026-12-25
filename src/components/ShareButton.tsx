import { useState } from 'react';
import { Check, MessageCircle, Share2 } from 'lucide-react';
import { whatsappUrl } from '../lib/share';

/** Opens WhatsApp with a message and a link to `path`. The visitor's photo is never included. */
export function WhatsApp({ message, path, label = 'Share on WhatsApp' }: { message: string; path: string; label?: string }) {
  return (
    <a
      className="btn btn-line"
      href={whatsappUrl(message, window.location.origin + path)}
      target="_blank"
      rel="noopener"
    >
      <MessageCircle size={18} aria-hidden="true" /> {label}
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
