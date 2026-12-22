import { useState } from 'react';
import { Check, Code2, Copy, Heart } from 'lucide-react';
import { SHELTER_PETS } from '../data/shelterPets';
import { PetPortrait } from './PetPortrait';

interface EmbedWidgetCardProps {
  onSponsorPet: (petId: string) => void;
}

export function EmbedWidgetCard({ onSponsorPet }: EmbedWidgetCardProps) {
  const [petId, setPetId] = useState(SHELTER_PETS[0].id);
  const [copied, setCopied] = useState(false);

  const pet = SHELTER_PETS.find((p) => p.id === petId) ?? SHELTER_PETS[0];
  const primaryMilestone = pet.milestones[0];
  const pct = Math.round(
    (primaryMilestone.fundedCount / primaryMilestone.goalCount) * 100,
  );

  const embedSnippet = `<div data-pawtwin-pet="${pet.id}" data-theme="claude-amber"></div>\n<script async src="https://pawtwin.example/widget.js"></script>`;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(embedSnippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(true);
    }
  }

  return (
    <section
      className="card embed-card"
      aria-label="Embeddable PetFinder.my Widget Preview"
    >
      <div className="card-header">
        <div>
          <span className="pill pill-sage">
            <Code2 size={13} /> PetFinder.my Add-On Preview
          </span>
          <h2 style={{ marginTop: 8 }}>
            Drop-In Widget for Any Shelter Listing
          </h2>
          <p className="muted">
            Beyond the standalone app, shelters or PetFinder.my can embed a
            lightweight Care Pack card on any pet listing with 2 lines of HTML —
            zero backend changes required.
          </p>
        </div>
      </div>

      <div className="embed-split">
        <div className="embed-preview-shell">
          <div className="embed-mini-card">
            <PetPortrait
              species={pet.species}
              coatColor={pet.avatarCoat}
              accentColor={pet.avatarAccent}
              name={pet.name}
              photoUrl={pet.photoUrl}
              size={64}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="embed-mini-top">
                <strong>Help {pet.name} while waiting</strong>
                <span className="pill pill-amber tabular">
                  {pet.daysWaiting}d
                </span>
              </div>
              <div className="progress-track" aria-hidden="true">
                <div className="progress-fill" style={{ width: `${pct}%` }} />
              </div>
              <span className="muted small tabular">
                {primaryMilestone.label}: {primaryMilestone.fundedCount}/
                {primaryMilestone.goalCount} funded · RM{' '}
                {primaryMilestone.amountRm}
              </span>
            </div>
            <button
              type="button"
              className="nav-cta"
              onClick={() => onSponsorPet(pet.id)}
            >
              <Heart size={13} style={{ verticalAlign: 'middle' }} /> Fund
            </button>
          </div>
        </div>

        <div className="embed-code-col">
          <div className="sim-pet-bar" role="group" aria-label="Preview pet widget">
            {SHELTER_PETS.slice(0, 4).map((p) => (
              <button
                key={p.id}
                type="button"
                className={`chip ${p.id === pet.id ? 'chip-active' : ''}`}
                onClick={() => setPetId(p.id)}
              >
                {p.name}
              </button>
            ))}
          </div>
          <pre className="code-snippet">
            <code>{embedSnippet}</code>
          </pre>
          <button type="button" className="btn-secondary" onClick={handleCopy}>
            {copied ? <Check size={15} /> : <Copy size={15} />}
            {copied ? 'Embed snippet copied!' : 'Copy 2-Line Embed Code'}
          </button>
        </div>
      </div>
    </section>
  );
}
