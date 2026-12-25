import { useEffect, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, Share2 } from 'lucide-react';
import { SHELTER_PETS } from '../data/shelterPets';
import { familyHash, nextInLine } from '../lib/nextInLine';
import type { OwnPet } from '../lib/saved';

/** The link a rescuer sends the family of a pet they've marked as home. */
export function FamilyLinkCard({ home, own }: { home: OwnPet; own: OwnPet[] }) {
  const [said, setSaid] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.scrollIntoView({ block: 'nearest' });
  }, []);
  const waiting = own.filter((o) => !o.home);
  const next = nextInLine(home.pet, waiting.length ? waiting.map((o) => o.pet) : SHELTER_PETS)!;
  const code = waiting.find((o) => o.pet.id === next.pet.id)?.code;
  const name = home.listing.name;
  const url = `${window.location.origin}/${familyHash(name, code ? { code } : { id: next.pet.id })}`;
  return (
    <div className="add-done" ref={ref} tabIndex={-1} role="status">
      <h3>{name} is home!</h3>
      <p>
        Send the family this link. They’ll meet {next.pet.name}, who is next in line
        {code ? '' : '. You have nobody else waiting, so this is an example pet'}.
      </p>
      <div className="actions">
        <button
          type="button"
          className="btn btn-main"
          onClick={() => navigator.clipboard.writeText(url).then(() => setSaid('Copied'), () => setSaid('failed'))}
        >
          {said === 'Copied' ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
          {said === 'Copied' ? 'Copied' : 'Copy family’s link'}
        </button>
        {'share' in navigator && (
          <button
            type="button"
            className="btn btn-line"
            onClick={() => void navigator.share({ title: `${name} is home`, url }).catch(() => undefined)}
          >
            <Share2 size={18} aria-hidden="true" /> Share
          </button>
        )}
        <a className="btn btn-line" href={url} target="_blank" rel="noopener">
          <ExternalLink size={18} aria-hidden="true" /> Open page
        </a>
      </div>
      {said === 'failed' && (
        <label className="field-box" htmlFor="family-link">
          <span>Your browser blocked copying. Select this and copy it:</span>
          <input id="family-link" readOnly value={url} onFocus={(e) => e.target.select()} />
        </label>
      )}
    </div>
  );
}
