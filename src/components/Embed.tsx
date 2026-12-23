import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { SHELTER_PETS } from '../data/shelterPets';
import type { ShelterPet } from '../types';
import { rm } from '../lib/money';
import type { OwnPet } from '../lib/saved';

/** The small card itself, for demo pets and rescuers' own. */
export function WidgetCard({ pet, href }: { pet: ShelterPet; href: string }) {
  const need = pet.milestones.find((m) => m.fundedCount < m.goalCount) ?? pet.milestones[0];
  return (
    <a className="widget" href={href} target="_blank" rel="noopener">
      <img src={pet.photoUrl} alt="" width={512} height={512} />
      <span>
        <strong>
          {pet.daysWaiting > 0
            ? `${pet.name} has waited ${pet.daysWaiting} ${pet.daysWaiting === 1 ? 'day' : 'days'}`
            : `${pet.name} needs a home`}
        </strong>
        <span className="pips" role="img" aria-label={`${need.fundedCount} of ${need.goalCount} funded`}>
          {Array.from({ length: need.goalCount }, (_, i) => (
            <i key={i} className={i < need.fundedCount ? 'on' : ''} />
          ))}
        </span>
        <em>
          {need.label}, {rm(need.amountRm)}
        </em>
      </span>
    </a>
  );
}

/** What `/?embed=<pet id>` renders inside another site's iframe. */
export function EmbedWidget({ petId }: { petId: string }) {
  const pet = SHELTER_PETS.find((p) => p.id === petId);
  if (!pet) return <p className="widget-missing">This pet is no longer listed.</p>;
  return <WidgetCard pet={pet} href={`/?pet=${pet.id}#help`} />;
}

export function EmbedSection({ own }: { own: OwnPet[] }) {
  const cards = [
    ...own.map((o) => ({ pet: o.pet, path: `/?embed=own#pet=${o.code}` })),
    ...SHELTER_PETS.map((pet) => ({ pet, path: `/?embed=${pet.id}` })),
  ];
  const [petId, setPetId] = useState('');
  const { pet: shown, path } = cards.find((c) => c.pet.id === petId) ?? cards[0];
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null);
  const src = `${window.location.origin}${path}`;
  const snippet = `<iframe src="${src}" width="340" height="132" style="border:0" title="Help this pet"></iframe>`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied('yes');
    } catch {
      setCopied('failed');
    }
    window.setTimeout(() => setCopied(null), 2500);
  }

  return (
    <section className="band pandan" id="embed" aria-labelledby="embed-title">
      <div className="embed">
        <div>
          <h2 id="embed-title">Put it on any listing</h2>
          <p>One line of HTML adds this to a PetFinder.my page or a shelter’s own site.</p>
          <div className="thumbs" role="group" aria-label="Pet to show">
            {cards.map(({ pet: p }) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={p === shown}
                onClick={() => setPetId(p.id)}
              >
                <img src={p.photoUrl} alt="" width={40} height={40} />
                {p.name}
              </button>
            ))}
          </div>
        </div>
        <div className="embed-out">
          <iframe key={path} src={path} title="Widget preview" width={340} height={132} />
          <pre>
            <code>{snippet}</code>
          </pre>
          <button type="button" className="btn btn-green" onClick={copy}>
            {copied === 'yes' ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
            {copied === 'yes' ? 'Copied' : copied === 'failed' ? 'Select the code to copy it' : 'Copy code'}
          </button>
        </div>
      </div>
    </section>
  );
}
