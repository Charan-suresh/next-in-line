import { PawPrint } from 'lucide-react';
import { SHELTER_PETS } from '../data/shelterPets';

/** Decorative, slow-moving ribbon of waiting pets. Real info lives in the gallery. */
export function PetMarquee() {
  const items = SHELTER_PETS.map((p) => `${p.name} · ${p.daysWaiting} days waiting`);
  const loop = [...items, ...items];

  return (
    <div className="pet-marquee" aria-hidden="true">
      <div className="pet-marquee-track">
        {loop.map((text, i) => (
          <span key={i} className="pet-marquee-item">
            <PawPrint size={14} /> {text}
          </span>
        ))}
      </div>
    </div>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer reveal">
      <h2>
        Somewhere, a <em>Kopi</em> or a <em>Nori</em> is waiting for you to scroll
        back up.
      </h2>
      <div className="hero-actions" style={{ justifyContent: 'center' }}>
        <a className="btn-dark-pill" href="#studio">
          Find my Rescue Twin
        </a>
        <a className="btn-text-link" href="#rescues">
          Browse waiting pets
        </a>
      </div>
      <p className="muted small footer-note">
        Hackathon prototype for PetFinder.my · AI Fur Good. Shelter profiles,
        payments, and sponsors are simulated; portraits are AI-generated. No live
        PetFinder.my data is scraped or queried.
      </p>
    </footer>
  );
}
