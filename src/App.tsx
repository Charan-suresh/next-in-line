import { useMemo, useState } from 'react';
import { SHELTER_PETS } from './data/shelterPets';
import { rankRescueTwins } from './lib/scoring';
import { type AnalyzedPetPhoto, SAMPLE_PHOTOS } from './lib/imageBrowser';
import { PhotoStudio } from './components/PhotoStudio';
import { SponsorPanel } from './components/SponsorPanel';
import { DailyGame } from './components/DailyGame';
import { CostImpactCard } from './components/CostImpactCard';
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

  function handleCompleteFunding(
    petId: string,
    milestoneId: string,
    amountRm: number,
  ) {
    const key = `${petId}:${milestoneId}`;
    setFundedOverrides((prev) => ({ ...prev, [key]: (prev[key] ?? 0) + 1 }));
    setTotalRaisedRm((prev) => prev + amountRm);
  }

  return (
    <main className="app-shell">
      <header className="hero">
        <span className="badge">PetFinder.my · AI Fur Good Prototype</span>
        <h1>PawTwin</h1>
        <p>
          Score your pet&apos;s photo privately in your browser, meet their
          shelter Rescue Twin, and turn everyday pet-lover moments into steady
          micro-funding.
        </p>
        {totalRaisedRm > 0 && (
          <div className="impact-pill">
            Demo session raised: <strong>RM {totalRaisedRm}</strong> (~$
            {(totalRaisedRm / 4.45).toFixed(2)})
          </div>
        )}
      </header>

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
        onSponsorClick={(match) => setSelectedSponsorMatch(match)}
      />

      {selectedSponsorMatch && (
        <SponsorPanel
          match={selectedSponsorMatch}
          currentPhoto={currentPhoto}
          fundedOverrides={fundedOverrides}
          onCompleteFunding={handleCompleteFunding}
          onClose={() => setSelectedSponsorMatch(null)}
        />
      )}

      <DailyGame
        verifiedMeals={verifiedMeals}
        onVerifiedMeal={() => setVerifiedMeals((m) => m + 1)}
      />

      <CostImpactCard />
    </main>
  );
}
