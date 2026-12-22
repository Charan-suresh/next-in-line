import { useMemo, useState } from 'react';
import { ArrowRight, Heart, PawPrint, Sparkles } from 'lucide-react';
import { SHELTER_PETS } from './data/shelterPets';
import { rankRescueTwins } from './lib/scoring';
import { type AnalyzedPetPhoto, SAMPLE_PHOTOS } from './lib/imageBrowser';
import { PhotoStudio } from './components/PhotoStudio';
import { SponsorPanel } from './components/SponsorPanel';
import { DailyGame } from './components/DailyGame';
import { CostImpactCard } from './components/CostImpactCard';
import { PawStampLayer } from './components/PawStampLayer';
import type { Species, TwinMatch } from './types';

export default function App() {
  const [currentPhoto, setCurrentPhoto] = useState<AnalyzedPetPhoto>(
    SAMPLE_PHOTOS[0],
  );
  const [speciesFilter, setSpeciesFilter] = useState<Species | 'all'>('all');
  const [selectedTwinId, setSelectedTwinId] = useState<string>('');
  const [selectedSponsorMatch, setSelectedSponsorMatch] =
    useState<TwinMatch | null>(null);
  const [fundedOverrides, setFundedOverrides] = useState<Record<string, number>>(
    {},
  );
  const [totalRaisedRm, setTotalRaisedRm] = useState<number>(0);
  const [verifiedMeals, setVerifiedMeals] = useState<number>(0);

  const matches = useMemo(
    () =>
      rankRescueTwins(
        currentPhoto.analysis.features,
        speciesFilter,
        SHELTER_PETS,
      ),
    [currentPhoto.analysis.features, speciesFilter],
  );

  const activeTwin =
    matches.find((m) => m.pet.id === selectedTwinId) ?? matches[0];

  function handleCompleteFunding(
    petId: string,
    milestoneIds: string[],
    amountRm: number,
  ) {
    setFundedOverrides((prev) => {
      const next = { ...prev };
      for (const mid of milestoneIds) {
        const key = `${petId}:${mid}`;
        next[key] = (next[key] ?? 0) + 1;
      }
      return next;
    });
    setTotalRaisedRm((prev) => prev + amountRm);
  }

  function jumpToSponsor(match: TwinMatch) {
    setSelectedSponsorMatch(match);
    requestAnimationFrame(() => {
      document.getElementById('sponsor')?.scrollIntoView({ behavior: 'smooth' });
    });
  }

  return (
    <main className="app-shell">
      <PawStampLayer />
      <header className="site-header">
        <nav aria-label="Primary">
          <ul className="nav-pills">
            <li>
              <a className="nav-pill" href="#studio">
                Pet Studio
              </a>
            </li>
            <li>
              <a className="nav-pill" href="#game">
                Daily Game
              </a>
            </li>
            <li>
              <a className="nav-pill" href="#economics">
                Unit Economics
              </a>
            </li>
          </ul>
        </nav>

        <a className="brand-wordmark" href="#top" id="top">
          <span className="brand-paw" aria-hidden="true">
            <PawPrint size={19} />
          </span>
          PawTwin
        </a>

        <div className="nav-right">
          {totalRaisedRm > 0 && (
            <span className="raised-chip tabular" role="status">
              Raised RM {totalRaisedRm} (~${(totalRaisedRm / 4.45).toFixed(2)})
            </span>
          )}
          <button
            type="button"
            className="nav-cta"
            onClick={() => activeTwin && jumpToSponsor(activeTwin)}
          >
            Sponsor {activeTwin?.pet.name ?? 'Twin'}
          </button>
        </div>
      </header>

      <section className="editorial-hero" aria-label="PawTwin Introduction">
        <div className="hero-copy">
          <span className="badge">PetFinder.my · AI Fur Good</span>
          <h1>
            Turn your pet&apos;s portrait into a <em>rescue&apos;s lifeline.</em>
          </h1>
          <p className="hero-lead">
            Score your pet&apos;s photo privately in your browser, meet their
            overlooked shelter Rescue Twin, and fund concrete meals and vet care
            at near-zero operating cost.
          </p>
          <div className="hero-actions">
            <a className="btn-dark-pill" href="#studio">
              Open Pet Studio <ArrowRight size={16} />
            </a>
            <a className="btn-text-link" href="#game">
              Play Daily Game
            </a>
          </div>
        </div>

        <div className="hero-collage" aria-hidden="true">
          <div className="collage-primary">
            <img
              src={currentPhoto.previewUrl || '/pets/milo.jpg'}
              alt=""
            />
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
              <div className="collage-secondary">
                <img
                  src={activeTwin.pet.photoUrl || '/pets/kopi.jpg'}
                  alt=""
                />
                <div className="collage-secondary-meta">
                  <strong>{activeTwin.pet.name}</strong>
                  <span className="muted small tabular">
                    <Heart size={11} style={{ verticalAlign: 'middle' }} />{' '}
                    {activeTwin.pet.daysWaiting}d
                  </span>
                </div>
              </div>
            </>
          )}
        </div>
      </section>

      <div id="studio" className="section-block">
        <PhotoStudio
          currentPhoto={currentPhoto}
          speciesFilter={speciesFilter}
          matches={matches}
          selectedTwinId={selectedTwinId}
          onPhotoChange={(photo) => {
            setCurrentPhoto(photo);
            setSelectedTwinId('');
          }}
          onSpeciesFilterChange={(sp) => {
            setSpeciesFilter(sp);
            setSelectedTwinId('');
          }}
          onSelectTwin={setSelectedTwinId}
          onSponsorClick={jumpToSponsor}
        />
      </div>

      {selectedSponsorMatch && (
        <div id="sponsor" className="section-block">
          <SponsorPanel
            key={selectedSponsorMatch.pet.id}
            match={selectedSponsorMatch}
            currentPhoto={currentPhoto}
            fundedOverrides={fundedOverrides}
            onCompleteFunding={handleCompleteFunding}
            onClose={() => setSelectedSponsorMatch(null)}
          />
        </div>
      )}

      <div className="pet-trail-divider" aria-hidden="true">
        <span />
        <PawPrint size={15} />
        <PawPrint size={13} style={{ transform: 'rotate(18deg)' }} />
        <PawPrint size={15} style={{ transform: 'rotate(-14deg)' }} />
        <span />
      </div>

      <div id="game" className="section-block">
        <DailyGame
          verifiedMeals={verifiedMeals}
          onVerifiedMeal={() => setVerifiedMeals((m) => m + 1)}
        />
      </div>

      <div id="economics" className="section-block">
        <CostImpactCard />
      </div>
    </main>
  );
}
