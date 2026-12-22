import { useMemo, useState } from 'react';
import { PawPrint } from 'lucide-react';
import { SHELTER_PETS } from './data/shelterPets';
import { rankRescueTwins } from './lib/scoring';
import { type AnalyzedPetPhoto, SAMPLE_PHOTOS } from './lib/imageBrowser';
import { PhotoStudio } from './components/PhotoStudio';
import { SponsorPanel } from './components/SponsorPanel';
import { DailyGame } from './components/DailyGame';
import { CostImpactCard } from './components/CostImpactCard';
import { PawStampLayer } from './components/PawStampLayer';
import { ScrollPawProgress } from './components/ScrollPawProgress';
import { Hero } from './components/Hero';
import { HowItWorks } from './components/HowItWorks';
import { WaitingPetsGallery } from './components/WaitingPetsGallery';
import { MissionStats } from './components/MissionStats';
import { PetMarquee, SiteFooter } from './components/SiteChrome';
import { useScrolledPast, useScrollMotionFallbacks } from './hooks/useMotion';
import type { Species, TwinMatch } from './types';

export default function App() {
  useScrollMotionFallbacks();
  const scrolled = useScrolledPast();

  const [currentPhoto, setCurrentPhoto] = useState<AnalyzedPetPhoto>(SAMPLE_PHOTOS[0]);
  const [speciesFilter, setSpeciesFilter] = useState<Species | 'all'>('all');
  const [selectedTwinId, setSelectedTwinId] = useState<string>('');
  const [selectedSponsorMatch, setSelectedSponsorMatch] = useState<TwinMatch | null>(null);
  const [fundedOverrides, setFundedOverrides] = useState<Record<string, number>>({});
  const [totalRaisedRm, setTotalRaisedRm] = useState<number>(0);
  const [verifiedMeals, setVerifiedMeals] = useState<number>(0);

  const matches = useMemo(
    () => rankRescueTwins(currentPhoto.analysis.features, speciesFilter, SHELTER_PETS),
    [currentPhoto.analysis.features, speciesFilter],
  );
  const allMatches = useMemo(
    () => rankRescueTwins(currentPhoto.analysis.features, 'all', SHELTER_PETS),
    [currentPhoto.analysis.features],
  );

  const activeTwin = matches.find((m) => m.pet.id === selectedTwinId) ?? matches[0];

  function handleCompleteFunding(petId: string, milestoneIds: string[], amountRm: number) {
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
      document.getElementById('sponsor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  function sponsorPetById(petId: string) {
    const match = allMatches.find((m) => m.pet.id === petId);
    if (match) jumpToSponsor(match);
  }

  return (
    <>
      <ScrollPawProgress />
      <PawStampLayer />
      <main className="app-shell">
        <header className={`site-header ${scrolled ? 'is-stuck' : ''}`}>
          <nav aria-label="Primary">
            <ul className="nav-pills">
              <li>
                <a className="nav-pill" href="#studio">Pet Studio</a>
              </li>
              <li>
                <a className="nav-pill" href="#rescues">Rescues</a>
              </li>
              <li>
                <a className="nav-pill" href="#game">Daily Game</a>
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
              <span key={totalRaisedRm} className="raised-chip tabular raised-bump" role="status">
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

        <Hero currentPhoto={currentPhoto} activeTwin={activeTwin} />

        <PetMarquee />

        <HowItWorks />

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
          <div id="sponsor" className="section-block sponsor-enter">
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

        <div id="rescues" className="section-block">
          <WaitingPetsGallery onSponsorPet={sponsorPetById} />
        </div>

        <div className="section-block">
          <MissionStats />
        </div>

        <div id="game" className="section-block reveal">
          <DailyGame
            verifiedMeals={verifiedMeals}
            onVerifiedMeal={() => setVerifiedMeals((m) => m + 1)}
          />
        </div>

        <div id="economics" className="section-block reveal">
          <CostImpactCard />
        </div>

        <SiteFooter />
      </main>
    </>
  );
}
