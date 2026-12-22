import { ArrowRight, Cat, Dog, Heart, PawPrint, Sparkles } from 'lucide-react';
import type { TwinMatch } from '../types';
import type { AnalyzedPetPhoto } from '../lib/imageBrowser';
import { TiltCard } from './TiltCard';

interface HeroProps {
  currentPhoto: AnalyzedPetPhoto;
  activeTwin?: TwinMatch;
}

const DECOR = [
  { top: '8%', left: '4%', size: 26, rot: -18, speed: 1.4 },
  { top: '62%', left: '1%', size: 18, rot: 22, speed: 0.8 },
  { top: '14%', left: '46%', size: 16, rot: 8, speed: 1.9 },
  { top: '80%', left: '40%', size: 22, rot: -30, speed: 1.1 },
  { top: '4%', left: '92%', size: 20, rot: 26, speed: 1.6 },
];

export function Hero({ currentPhoto, activeTwin }: HeroProps) {
  return (
    <section className="editorial-hero" aria-labelledby="hero-title">
      <div className="hero-decor" aria-hidden="true">
        {DECOR.map((d, i) => (
          <span
            key={i}
            className="decor-paw"
            style={{
              top: d.top,
              left: d.left,
              ['--rot' as string]: `${d.rot}deg`,
              ['--speed' as string]: d.speed,
            }}
          >
            <PawPrint size={d.size} />
          </span>
        ))}
      </div>

      <div className="hero-copy hero-enter">
        <span className="badge">
          <Dog size={13} /> <Cat size={13} /> PetFinder.my · AI Fur Good
        </span>
        <h1 id="hero-title">
          Find your pet&apos;s <em>Rescue Twin.</em> Help them home.
        </h1>
        <p className="hero-lead">
          Snap your cat or dog, get an instant in-browser photo score, and meet
          the overlooked shelter look-alike who&apos;s been waiting 100+ days.
          Fund their kibble, vaccines, and vet care in two taps.
        </p>
        <div className="hero-actions">
          <a className="btn-dark-pill" href="#studio">
            Find my Rescue Twin <ArrowRight size={16} />
          </a>
          <a className="btn-text-link" href="#rescues">
            Meet the waiting pets
          </a>
        </div>
        <p className="muted small" style={{ marginTop: 12 }}>
          No pet at home yet?{' '}
          <a href="#game" className="inline-accent-link">
            Play Match the Personality to unlock free sponsor meals →
          </a>
        </p>
        <ul className="hero-proof" aria-label="Key facts">
          <li>
            <strong className="tabular">28%</strong> of rescues wait 100+ days
          </li>
          <li>
            <strong className="tabular">$0</strong> server cost for photo AI
          </li>
          <li>
            <strong className="tabular">100%</strong> photo privacy on-device
          </li>
        </ul>
      </div>

      <TiltCard className="hero-tilt hero-enter hero-enter-late">
        <div className="hero-collage">
          <div className="collage-primary">
            <img
              key={currentPhoto.previewUrl}
              className="photo-swap"
              src={currentPhoto.previewUrl || '/pets/milo.jpg'}
              alt={`Your pet photo: ${currentPhoto.label}`}
            />
            <span className="collage-sheen" aria-hidden="true" />
            <span className="collage-caption tabular">
              Pawpularity {currentPhoto.analysis.pawpularityScore}/100 · Grade{' '}
              {currentPhoto.analysis.grade}
            </span>
          </div>

          {activeTwin && (
            <>
              <span className="match-float-pill tabular">
                <Sparkles size={13} />{' '}
                {Math.round(activeTwin.visualSimilarity * 100)}% Twin Match
              </span>
              <div key={activeTwin.pet.id} className="collage-secondary twin-flip-in">
                <img
                  src={activeTwin.pet.photoUrl || '/pets/kopi.jpg'}
                  alt={`Rescue Twin ${activeTwin.pet.name}`}
                />
                <div className="collage-secondary-meta">
                  <strong>{activeTwin.pet.name}</strong>
                  <span className="muted small tabular">
                    <Heart size={11} style={{ verticalAlign: 'middle' }} />{' '}
                    {activeTwin.pet.daysWaiting}d waiting
                  </span>
                </div>
              </div>
            </>
          )}
        </div>
      </TiltCard>
    </section>
  );
}
