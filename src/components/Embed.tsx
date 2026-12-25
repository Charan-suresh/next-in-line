import { useState } from 'react';
import { Check, Copy, House, PawPrint } from 'lucide-react';
import { SHELTER_PETS } from '../data/shelterPets';
import type { ShelterPet } from '../types';
import { rm } from '../lib/money';
import type { OwnPet } from '../lib/saved';
import { NEXT_WIDGET } from './NextInLine';
import { TWIN_WIDGET } from './TwinWidget';

const TOOLS = [
  { id: 'next', name: 'Next in line', Icon: House, path: '/?embed=next&home=my-dog-001', title: 'Meet the pet who’s next', size: NEXT_WIDGET },
  { id: 'twin', name: 'Twin finder', Icon: PawPrint, path: '/?embed=twin', title: 'Find your pet’s rescue twin', size: TWIN_WIDGET },
];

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
  const [petId, setPetId] = useState('next');
  const card = cards.find((c) => c.pet.id === petId);
  const tool = TOOLS.find((t) => t.id === petId) ?? TOOLS[0];
  const path = card?.path ?? tool.path;
  const { width, height } = card ? { width: 340, height: 132 } : tool.size;
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null);
  const src = `${window.location.origin}${path}`;
  const snippet = `<iframe src="${src}" width="${width}" height="${height}" style="border:0;max-width:100%" title="${card ? 'Help this pet' : tool.title}"></iframe>`;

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
    <section className="band blush" id="embed" aria-labelledby="embed-title">
      <div className="embed">
        <div>
          <h2 id="embed-title">Put it on any site</h2>
          <p>
            One line of HTML adds “next in line” to the page a family sees when an adoption goes
            through, on PetFinder.my or a shelter’s own site. The twin finder and single pets work
            anywhere. For now they show the example rescues.
          </p>
          <div className="thumbs" role="group" aria-label="What to show">
            {TOOLS.map(({ id, name, Icon }) => (
              <button key={id} type="button" aria-pressed={!card && id === tool.id} onClick={() => setPetId(id)}>
                <i className="thumb-icon"><Icon size={20} aria-hidden="true" /></i>
                {name}
              </button>
            ))}
            {cards.map(({ pet: p }) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={p === card?.pet}
                onClick={() => setPetId(p.id)}
              >
                <img src={p.photoUrl} alt="" width={40} height={40} />
                {p.name}
              </button>
            ))}
          </div>
        </div>
        <div className="embed-out">
          <iframe key={path} src={path} title="Widget preview" width={width} height={height} />
          <pre>
            <code>{snippet}</code>
          </pre>
          <button type="button" className="btn btn-blue" onClick={copy}>
            {copied === 'yes' ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
            {copied === 'yes' ? 'Copied' : copied === 'failed' ? 'Select the code to copy it' : 'Copy code'}
          </button>
        </div>
      </div>
    </section>
  );
}
