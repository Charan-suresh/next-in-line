import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, PawPrint } from 'lucide-react';
import { SHELTER_PETS } from './data/shelterPets';
import { rankTwins } from './lib/scoring';
import { readPhoto } from './lib/photoModel';
import type { PetLook } from './lib/twinModel';
import { type AnalyzedPetPhoto, analyzeUploadedFile, SAMPLE_PHOTOS } from './lib/imageBrowser';
import { Cutout } from './components/Cutout';
import { DayCount } from './components/DayCount';
import { Hero } from './components/Hero';
import { NextInLine } from './components/NextInLine';
import { TwinStudio } from './components/TwinStudio';
import { WaitingLine } from './components/WaitingLine';
import { CarePack } from './components/CarePack';
import { WhoAmI } from './components/WhoAmI';
import { AddPet } from './components/AddPet';
import { PhotoPicker } from './components/PhotoPicker';
import { RescuerTool } from './components/RescuerTool';
import { Evidence } from './components/Evidence';
import { Economics } from './components/Economics';
import { EmbedSection } from './components/Embed';
import { SiteMenu } from './components/SiteMenu';
import { type Page, pageOf, TITLES } from './lib/pages';
import { useGifts, useMonthly, useOwnPets } from './lib/saved';
import { sharedPetId } from './lib/share';
import { Staying } from './components/MonthlyGift';
import type { Species } from './types';

/** Sections on another page are reached through the address, so Back works. */
function scrollTo(id: string) {
  const section = document.getElementById(id);
  if (section?.closest('[hidden]')) window.location.hash = id;
  else requestAnimationFrame(() => section?.scrollIntoView({ block: 'start' }));
}

const SHADOW = SHELTER_PETS.find((p) => p.id === 'my-dog-003')!;

const NAV = [
  ['next', 'How it works'],
  ['twin', 'Find a twin'],
  ['waiting', 'Who’s waiting'],
  ['play', 'Play'],
  ['rescuers', 'For rescuers'],
  ['evidence', 'Evidence and costs'],
] as const;

/** Sections without their own link light up their neighbour's. */
const PART_OF: Record<string, string> = {
  help: 'twin',
  staying: 'twin',
  add: 'rescuers',
  listing: 'rescuers',
  embed: 'rescuers',
  costs: 'evidence',
};

/** Id of the section crossing the middle of the screen. */
function useSectionInView(page: Page) {
  const [id, setId] = useState('');
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) {
          setId((now) => (isIntersecting ? target.id : now === target.id ? '' : now));
        }
      },
      { rootMargin: '-50% 0px -50% 0px' },
    );
    document.querySelectorAll('main section').forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, [page]);
  return id;
}

/** The page named in the address. Pages stay mounted once opened, so half-filled forms survive. */
function usePage() {
  const [{ page, id }, setPlace] = useState(() => {
    const first = window.location.hash.slice(1);
    return { page: pageOf(first) ?? ('home' as Page), id: '' };
  });
  const seen = useRef(new Set<Page>());
  seen.current.add(page);
  const left = useRef<Partial<Record<Page, number>>>({});
  const now = useRef(page);

  useEffect(() => {
    const follow = () => {
      const to = window.location.hash.slice(1);
      const next = pageOf(to);
      if (!next || next === now.current) return; // the browser scrolls within a page
      left.current[now.current] = window.scrollY;
      now.current = next;
      setPlace({ page: next, id: to });
    };
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, []);

  const opened = useRef(page);
  useLayoutEffect(() => {
    document.title = TITLES[page];
    if (opened.current === page) return;
    opened.current = page;
    const section = document.getElementById(id);
    const first = section?.parentElement?.firstElementChild === section;
    if (section && !first) section.scrollIntoView({ behavior: 'instant', block: 'start' });
    // Only Back leads to an address with no section, so return to where they were.
    else window.scrollTo({ behavior: 'instant', top: section ? 0 : (left.current[page] ?? 0) });
    section?.focus({ preventScroll: true });
  }, [page, id]);

  return { page, seen: seen.current };
}

/** `/?pet=<id>` comes from the embed widget, `/twin/<id>/` from a friend. */
function linkedPet(): string {
  const id = new URLSearchParams(window.location.search).get('pet') ?? sharedPetId(window.location.pathname);
  return SHELTER_PETS.some((p) => p.id === id) ? id! : '';
}

const SHARED = SHELTER_PETS.find((p) => p.id === sharedPetId(window.location.pathname));

export default function App() {
  const { funded, raised, meals, give, addMeals } = useGifts();
  const monthly = useMonthly();
  const given = raised + monthly.total;
  const { own, kept, save, setHome, remove } = useOwnPets();
  const [picked, setPicked] = useState<string[]>([]);
  const { page, seen } = usePage();
  const here = useSectionInView(page);
  const [photo, setPhoto] = useState<AnalyzedPetPhoto>(SAMPLE_PHOTOS[0]);
  /** What the photo model saw in an added photo; samples were read in advance. */
  const [read, setRead] = useState<PetLook | null>(null);
  const [checking, setChecking] = useState(false);
  const [ownLooks, setOwnLooks] = useState<Record<string, PetLook>>({});
  const pets = useMemo(
    () => [...own.filter((o) => !o.home).map((o) => ({ ...o.pet, look: ownLooks[o.photo] })), ...SHELTER_PETS],
    [own, ownLooks],
  );
  const [species, setSpecies] = useState<Species | 'all'>('all');
  const [twinId, setTwinId] = useState('');
  const [helpId, setHelpId] = useState(linkedPet);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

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
  const look = photo.samplePetId ? SHELTER_PETS.find((p) => p.id === photo.samplePetId)?.look : read;
  // The model has been downloaded by now, so reading the rescuer's own pets is quick.
  useEffect(() => {
    const next = own.find((o) => !ownLooks[o.photo]);
    if (!read || !next) return;
    let gone = false;
    readPhoto(next.photo).then(
      (r) => {
        if (!gone) setOwnLooks((l) => ({ ...l, [next.photo]: r.look }));
      },
      () => undefined,
    );
    return () => {
      gone = true;
    };
  }, [read, own, ownLooks]);

  // A sample is itself one of the rescues, so never match it to itself.
  const matches = useMemo(
    () =>
      rankTwins(
        { features, look },
        species,
        pets.filter((p) => p.id !== photo.samplePetId),
      ),
    [features, look, species, photo.samplePetId, pets],
  );
  const twin = matches.find((m) => m.pet.id === twinId) ?? matches[0];
  const chosen = pets.find((p) => p.id === helpId);
  const helping = useMemo(() => (chosen ? { pet: chosen, score: 0 } : twin), [chosen, twin]);

  /** Shadow leads the page until the visitor picks someone. */
  const featured = chosen || photo !== SAMPLE_PHOTOS[0] ? helping.pet : SHADOW;

  /** The longest wait among pets this visitor isn't already with. */
  const nextPet = pets
    .filter((p) => p.id !== helping.pet.id && !monthly.pledges.some((x) => x.petId === p.id))
    .sort((a, b) => b.daysWaiting - a.daysWaiting)[0];

  function usePhoto(next: AnalyzedPetPhoto) {
    setPhoto(next);
    setRead(null);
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
        <a className="wordmark" href="#top" aria-label="Next in Line, home">
          <PawPrint size={24} aria-hidden="true" /> Next in Line
        </a>
        <SiteMenu links={NAV} here={PART_OF[here] ?? here} />
        <button type="button" className="btn btn-main" onClick={() => help(featured.id)}>
          {given > 0 ? `RM ${given} given` : `Help ${featured.name}`}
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
        <div className="page" hidden={page !== 'home'}>
        <Hero onAddPhoto={addPhoto} shared={SHARED} onHelp={help} />
        <NextInLine />
        <TwinStudio
          photo={photo}
          look={look}
          checking={checking}
          onLook={setRead}
          onChecking={setChecking}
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
        <Staying monthly={monthly} pets={pets} onOpen={help} />
        <CarePack
          key={helping.pet.id}
          monthly={monthly}
          code={own.find((o) => o.pet.id === helping.pet.id)?.code}
          onMonthly={() => setHelpId(helping.pet.id)}
          next={nextPet && { name: nextPet.name, go: () => help(nextPet.id) }}
          match={helping}
          photo={photo}
          funded={funded}
          onPaid={(...gift) => {
            setHelpId(gift[0]); // a better twin arriving now must not replace the receipt
            give(...gift);
          }}
        />
        <WaitingLine onSponsor={help} />
        <WhoAmI meals={meals} onMeals={addMeals} />
        <nav className="doors" aria-label="More from Next in Line">
          <a href="#rescuers">
            <strong>For rescuers</strong>
            <span>Make your pet a page. When they’re adopted, send the family a link.</span>
            <ArrowRight size={34} aria-hidden="true" />
          </a>
          <a href="#evidence">
            <strong>Evidence and costs</strong>
            <span>How well the models work, and how much could reach rescuers.</span>
            <ArrowRight size={34} aria-hidden="true" />
          </a>
        </nav>
        </div>
        {seen.has('rescuers') && <div className="page" hidden={page !== 'rescuers'}>
        <PhotoPicker
          onUse={(previews) => {
            setPicked(previews);
            scrollTo('add');
          }}
        />
        <AddPet
          own={own}
          kept={kept}
          picked={picked}
          looks={ownLooks}
          onLook={(url, seen) => setOwnLooks((l) => ({ ...l, [url]: seen }))}
          onSave={save}
          onHome={(id, home) => {
            setHome(id, home);
            if (home) monthly.end(own.find((o) => o.listing.id === id)!.pet.id, 'home');
          }}
          onRemove={remove}
        />
        <RescuerTool pets={pets} />
        <EmbedSection own={own.filter((o) => !o.home)} />
        </div>}
        {seen.has('evidence') && <div className="page" hidden={page !== 'evidence'}>
          <Evidence />
          <Economics />
        </div>}
      </main>
      <footer>
        <div className="band sky foot">
          <div>
            <h2>
              Shadow is on day <DayCount days={SHADOW.daysWaiting} />
            </h2>
            <button type="button" className="btn btn-main" onClick={() => help(SHADOW.id)}>
              Help Shadow
            </button>
          </div>
          <Cutout photoUrl={SHADOW.photoUrl} alt="Shadow, an older dark-coated dog, lying down" />
        </div>
        <div className="band foot-note">
          <p>
            This is a working demonstration, built for the PetFinder.my AI Fur Good challenge. The
            six rescues, their rescuers and the sponsor are made up, their portraits are AI-generated,
            and no payment is taken.
          </p>
          <p>
            Pets you add stay on this device and in the links you share. The dots and the models come
            from datasets PetFinder.my published on Kaggle. Nothing is collected from the live site.
          </p>
        </div>
      </footer>
    </>
  );
}
