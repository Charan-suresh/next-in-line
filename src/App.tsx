import { useMemo, useState } from 'react';
import { SHELTER_PETS } from './data/shelterPets';
import { rankRescueTwins } from './lib/scoring';
import { type AnalyzedPetPhoto, SAMPLE_PHOTOS } from './lib/imageBrowser';
import { PhotoStudio } from './components/PhotoStudio';
import type { Species, TwinMatch } from './types';

export default function App() {
  const [currentPhoto, setCurrentPhoto] = useState<AnalyzedPetPhoto>(
    SAMPLE_PHOTOS[0],
  );
  const [speciesFilter, setSpeciesFilter] = useState<Species | 'all'>('all');
  const [selectedTwinId, setSelectedTwinId] = useState<string>('');
  const [selectedSponsorMatch, setSelectedSponsorMatch] =
    useState<TwinMatch | null>(null);

  const matches = useMemo(
    () =>
      rankRescueTwins(
        currentPhoto.analysis.features,
        speciesFilter,
        SHELTER_PETS,
      ),
    [currentPhoto.analysis.features, speciesFilter],
  );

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
        <p className="notice-banner" role="status">
          Ready to sponsor <strong>{selectedSponsorMatch.pet.name}</strong> —
          micro-sponsorship checkout arrives in the next slice.
        </p>
      )}
    </main>
  );
}
