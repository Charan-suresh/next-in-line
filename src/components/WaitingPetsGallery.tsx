import { useState } from 'react';
import { Cat, Dog, Heart, RotateCcw, BookOpen } from 'lucide-react';
import { SHELTER_PETS } from '../data/shelterPets';
import { predictLongStayRisk } from '../lib/scoring';

interface WaitingPetsGalleryProps {
  onSponsorPet: (petId: string) => void;
}

export function WaitingPetsGallery({ onSponsorPet }: WaitingPetsGalleryProps) {
  const [flipped, setFlipped] = useState<Record<string, boolean>>({});
  const pets = [...SHELTER_PETS].sort((a, b) => b.daysWaiting - a.daysWaiting);

  return (
    <section className="rescues-section" aria-labelledby="rescues-title">
      <div className="section-heading reveal">
        <span className="eyebrow">Waiting right now</span>
        <h2 id="rescues-title">Meet the pets who keep getting scrolled past.</h2>
        <p className="muted">
          Sorted by days in care. Flip a card to read their story and see what
          they need most.
        </p>
      </div>

      <ul className="flip-grid">
        {pets.map((pet, i) => {
          const risk = predictLongStayRisk(pet);
          const isFlipped = Boolean(flipped[pet.id]);
          const topNeed = [...pet.milestones].sort(
            (a, b) => a.fundedCount / a.goalCount - b.fundedCount / b.goalCount,
          )[0];
          const toggle = () =>
            setFlipped((prev) => ({ ...prev, [pet.id]: !prev[pet.id] }));

          return (
            <li
              key={pet.id}
              className="flip-slot reveal"
              style={{ ['--i' as string]: i % 3 }}
            >
              <div className={`flip-card ${isFlipped ? 'is-flipped' : ''}`}>
                <article className="flip-face flip-front" inert={isFlipped}>
                  <div className="flip-photo">
                    <img src={pet.photoUrl} alt={`${pet.name}, ${pet.breed}`} loading="lazy" />
                    <span className={`risk-badge risk-${risk.riskTier} flip-tag`}>
                      {pet.daysWaiting} days waiting
                    </span>
                  </div>
                  <div className="flip-body">
                    <div className="flip-title">
                      <h3>{pet.name}</h3>
                      <span className="species-chip">
                        {pet.species === 'dog' ? <Dog size={13} /> : <Cat size={13} />}
                        {pet.species === 'dog' ? 'Dog' : 'Cat'}
                      </span>
                    </div>
                    <p className="muted small">
                      {pet.breed} · {pet.state}
                    </p>
                    <button type="button" className="flip-btn" onClick={toggle}>
                      <BookOpen size={14} /> Read {pet.name}&apos;s story
                    </button>
                  </div>
                </article>

                <article className="flip-face flip-back" inert={!isFlipped}>
                  <h3>{pet.name}</h3>
                  <p className="flip-story">{pet.story}</p>
                  <dl className="flip-facts">
                    <div>
                      <dt>Long-stay risk</dt>
                      <dd className="tabular">
                        {Math.round(risk.probabilityOver100Days * 100)}%
                      </dd>
                    </div>
                    <div>
                      <dt>Monthly care</dt>
                      <dd className="tabular">RM {risk.estimatedMonthlyCostRm}</dd>
                    </div>
                    <div>
                      <dt>Most needed</dt>
                      <dd>{topNeed?.label}</dd>
                    </div>
                  </dl>
                  <div className="flip-actions">
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => onSponsorPet(pet.id)}
                    >
                      <Heart size={15} /> Sponsor {pet.name}
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={toggle}
                      aria-label={`Flip ${pet.name}'s card back`}
                    >
                      <RotateCcw size={15} />
                    </button>
                  </div>
                </article>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
