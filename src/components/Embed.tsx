import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { SHELTER_PETS } from '../data/shelterPets';
import { fundedCount, rm } from '../lib/money';

/** What `/?embed=<pet id>` renders inside another site's iframe. */
export function EmbedWidget({ petId }: { petId: string }) {
  const pet = SHELTER_PETS.find((p) => p.id === petId);
  if (!pet) return <p className="widget-missing">This pet is no longer listed.</p>;
  const need = pet.milestones.find((m) => fundedCount(pet, m, {}) < m.goalCount) ?? pet.milestones[0];
  return (
    <a className="widget" href={`/?pet=${pet.id}#help`} target="_blank" rel="noopener">
      <img src={pet.photoUrl} alt="" width={512} height={512} />
      <span>
        <strong>{pet.name} has waited {pet.daysWaiting} days</strong>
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

export function EmbedSection() {
  const [petId, setPetId] = useState(SHELTER_PETS[0].id);
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null);
  const src = `${window.location.origin}/?embed=${petId}`;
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
    <section className="band pink" id="embed" aria-labelledby="embed-title">
      <div className="embed">
        <div>
          <h2 id="embed-title">Put it on any listing</h2>
          <p>One line of HTML adds this to a PetFinder.my page or a shelter’s own site.</p>
          <div className="thumbs" role="group" aria-label="Pet to show">
            {SHELTER_PETS.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={p.id === petId}
                onClick={() => setPetId(p.id)}
              >
                <img src={p.photoUrl} alt="" width={40} height={40} />
                {p.name}
              </button>
            ))}
          </div>
        </div>
        <div className="embed-out">
          <iframe key={petId} src={`/?embed=${petId}`} title="Widget preview" width={340} height={132} />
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
