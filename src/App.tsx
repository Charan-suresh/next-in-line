import { useEffect, useMemo, useRef, useState } from 'react';
import { PawPrint } from 'lucide-react';
import { SHELTER_PETS } from './data/shelterPets';
import { rankRescueTwins } from './lib/scoring';
import { type AnalyzedPetPhoto, analyzeUploadedFile, SAMPLE_PHOTOS } from './lib/imageBrowser';
import { Hero } from './components/Hero';
import { TwinStudio } from './components/TwinStudio';
import { WaitingLine } from './components/WaitingLine';
import { CarePack } from './components/CarePack';
import { WhoAmI } from './components/WhoAmI';
import { RescuerTool } from './components/RescuerTool';
import { Evidence } from './components/Evidence';
import { Economics } from './components/Economics';
import { EmbedSection } from './components/Embed';
import type { Species } from './types';

const STORAGE_KEY = 'pawtwin_demo_state_v1';

function loadSavedState(): {
  fundedOverrides: Record<string, number>;
  totalRaisedRm: number;
  verifiedMeals: number;
} {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { fundedOverrides: {}, totalRaisedRm: 0, verifiedMeals: 0 };
    const parsed = JSON.parse(raw);
    return {
      fundedOverrides: parsed.fundedOverrides ?? {},
      totalRaisedRm: Number(parsed.totalRaisedRm) || 0,
      verifiedMeals: Number(parsed.verifiedMeals) || 0,
    };
  } catch {
    return { fundedOverrides: {}, totalRaisedRm: 0, verifiedMeals: 0 };
  }
}

const scrollTo = (id: string) =>
  requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }));

/** `/?pet=<id>` comes from the embed widget and opens straight on that pet. */
function linkedPet(): string {
  const id = new URLSearchParams(window.location.search).get('pet');
  return SHELTER_PETS.some((p) => p.id === id) ? id! : '';
}

export default function App() {
  const saved = useMemo(loadSavedState, []);
  const [photo, setPhoto] = useState<AnalyzedPetPhoto>(SAMPLE_PHOTOS[0]);
  const [species, setSpecies] = useState<Species | 'all'>('all');
  const [twinId, setTwinId] = useState('');
  const [helpId, setHelpId] = useState(linkedPet);
  const [funded, setFunded] = useState(saved.fundedOverrides);
  const [raised, setRaised] = useState(saved.totalRaisedRm);
  const [meals, setMeals] = useState(saved.verifiedMeals);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ fundedOverrides: funded, totalRaisedRm: raised, verifiedMeals: meals }),
      );
    } catch {
      // Private browsing can refuse storage; the demo still works without it.
    }
  }, [funded, raised, meals]);

  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!id) return;
    // Wait for the display font, which changes section heights, before jumping.
    void document.fonts.ready.then(() =>
      window.setTimeout(
        () => document.getElementById(id)?.scrollIntoView({ behavior: 'instant', block: 'start' }),
        60,
      ),
    );
  }, []);

  const features = photo.analysis.features;
  // A sample is itself one of the rescues, so never match it to itself.
  const matches = useMemo(
    () =>
      rankRescueTwins(
        features,
        species,
        SHELTER_PETS.filter((p) => p.id !== photo.samplePetId),
      ),
    [features, species, photo.samplePetId],
  );
  const everyone = useMemo(() => rankRescueTwins(features, 'all', SHELTER_PETS), [features]);
  const twin = matches.find((m) => m.pet.id === twinId) ?? matches[0];
  const helping = everyone.find((m) => m.pet.id === helpId) ?? twin;

  function usePhoto(next: AnalyzedPetPhoto) {
    setPhoto(next);
    setTwinId('');
    setHelpId('');
    setError(null);
  }

  async function readFile(file: File) {
    setLoading(true);
    setError(null);
    scrollTo('twin');
    try {
      usePhoto(await analyzeUploadedFile(file, 'dog'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'We could not read that photo.');
    } finally {
      setLoading(false);
    }
  }

  function help(petId: string) {
    setHelpId(petId);
    scrollTo('help');
  }

  const addPhoto = () => fileRef.current?.click();

  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="top">
        <a className="wordmark" href="#main">
          <PawPrint size={24} aria-hidden="true" /> PawTwin
        </a>
        <nav aria-label="Sections">
          <a href="#twin">Find a twin</a>
          <a href="#waiting">Who’s waiting</a>
          <a href="#play">Play</a>
          <a href="#rescuers">For rescuers</a>
          <a href="#costs">Costs</a>
        </nav>
        <button type="button" className="btn btn-yellow" onClick={() => help(helping.pet.id)}>
          {raised > 0 ? `RM ${raised} given` : `Help ${helping.pet.name}`}
        </button>
      </header>
      <input
        ref={fileRef}
        id="photo-file"
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void readFile(file);
        }}
      />
      <main id="main">
        <Hero onAddPhoto={addPhoto} />
        <TwinStudio
          photo={photo}
          species={species}
          matches={matches}
          active={twin}
          error={error}
          loading={loading}
          onAddPhoto={addPhoto}
          onDropFile={(f) => void readFile(f)}
          onSample={usePhoto}
          onSpecies={(s) => {
            setSpecies(s);
            setTwinId('');
          }}
          onPick={(id) => {
            setTwinId(id);
            setHelpId('');
          }}
          onSponsor={help}
        />
        <WaitingLine onSponsor={help} />
        <CarePack
          key={helping.pet.id}
          match={helping}
          photo={photo}
          funded={funded}
          onPaid={(petId, ids, amount) => {
            setFunded((prev) => {
              const next = { ...prev };
              for (const id of ids) next[`${petId}:${id}`] = (next[`${petId}:${id}`] ?? 0) + 1;
              return next;
            });
            setRaised((r) => r + amount);
          }}
        />
        <WhoAmI meals={meals} onMeals={(n) => setMeals((m) => m + n)} />
        <RescuerTool />
        <Evidence />
        <Economics />
        <EmbedSection />
      </main>
      <footer className="band blue foot">
        <h2>Someone is on day 215</h2>
        <button type="button" className="btn btn-yellow" onClick={() => help('my-dog-003')}>
          Help Shadow
        </button>
        <p className="fine">
          PawTwin is a prototype for the PetFinder.my AI Fur Good hackathon. The six rescues,
          payments and sponsors are made up, and the pet portraits are AI-generated. The dots and
          the models come from PetFinder.my’s published competition datasets. Nothing is collected
          from the live PetFinder.my site.
        </p>
      </footer>
    </>
  );
}
