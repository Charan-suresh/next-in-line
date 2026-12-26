import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, PawPrint } from 'lucide-react';
import { SHELTER_PETS } from './data/shelterPets';
import type { PetLook } from './lib/twinModel';
import { type AnalyzedPetPhoto, analyzeUploadedFile } from './lib/imageBrowser';
import { Cutout } from './components/Cutout';
import { DayCount } from './components/DayCount';
import { Hero } from './components/Hero';
import { BountyPool } from './components/BountyPool';
import { NextInLine } from './components/NextInLine';
import { WaitingLine } from './components/WaitingLine';
import { CarePack } from './components/CarePack';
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

/** Sections on another page are reached through the address, so Back works. */
function scrollTo(id: string) {
  const section = document.getElementById(id);
  if (section?.closest('[hidden]')) window.location.hash = id;
  else requestAnimationFrame(() => section?.scrollIntoView({ block: 'start' }));
}

const SHADOW = SHELTER_PETS.find((p) => p.id === 'my-dog-003')!;

const NAV = [
  ['bounties', 'Welcome bounties'],
  ['next', 'Adoption day'],
  ['waiting', 'Who’s waiting'],
  ['rescuers', 'For rescuers'],
  ['evidence', 'Evidence and costs'],
] as const;

/** Sections without their own link light up their neighbour's. */
const PART_OF: Record<string, string> = {
  help: 'waiting',
  staying: 'waiting',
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
  const { funded, raised, give } = useGifts();
  const monthly = useMonthly();
  const given = raised + monthly.total;
  const { own, kept, save, setHome, remove } = useOwnPets();
  const [picked, setPicked] = useState<string[]>([]);
  const { page, seen } = usePage();
  const here = useSectionInView(page);
  const [photo, setPhoto] = useState<AnalyzedPetPhoto | null>(null);
  const [photoError, setPhotoError] = useState('');
  const [ownLooks, setOwnLooks] = useState<Record<string, PetLook>>({});
  const pets = useMemo(
    () => [...own.filter((o) => !o.home).map((o) => ({ ...o.pet, look: ownLooks[o.photo] })), ...SHELTER_PETS],
    [own, ownLooks],
  );
  const [helpId, setHelpId] = useState(linkedPet);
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

  const chosen = pets.find((p) => p.id === helpId);
  const featured = chosen ?? SHADOW;
  const helping = useMemo(() => ({ pet: featured, score: 0 }), [featured]);

  /** The longest wait among pets this visitor isn't already with. */
  const nextPet = pets
    .filter((p) => p.id !== helping.pet.id && !monthly.pledges.some((x) => x.petId === p.id))
    .sort((a, b) => b.daysWaiting - a.daysWaiting)[0];

  async function readFile(file: File) {
    setPhotoError('');
    try {
      setPhoto(await analyzeUploadedFile(file, 'dog'));
    } catch (e) {
      setPhotoError(e instanceof Error ? e.message : 'We could not read that photo.');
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
          <BountyPool onSponsor={help} />
          <NextInLine />
          <Staying monthly={monthly} pets={pets} onOpen={help} />
          <CarePack
            key={helping.pet.id}
            monthly={monthly}
            code={own.find((o) => o.pet.id === helping.pet.id)?.code}
            onMonthly={() => setHelpId(helping.pet.id)}
            next={nextPet && { name: nextPet.name, go: () => help(nextPet.id) }}
            match={helping}
            photo={photo}
            photoError={photoError}
            onAddPhoto={addPhoto}
            funded={funded}
            onPaid={(...gift) => {
              setHelpId(gift[0]);
              give(...gift);
            }}
          />
          <WaitingLine onSponsor={help} />
          <nav className="doors" aria-label="More from Next in Line">
            <a href="#rescuers">
              <strong>For rescuers</strong>
              <span>
                Pick better photos, create a pet page, and drop our widget onto PetFinder.my.
              </span>
              <ArrowRight size={34} aria-hidden="true" />
            </a>
            <a href="#evidence">
              <strong>Evidence and costs</strong>
              <span>
                How our Wait Model targets bounties, and how much reaches rescuers each month.
              </span>
              <ArrowRight size={34} aria-hidden="true" />
            </a>
          </nav>
        </div>
        {seen.has('rescuers') && (
          <div className="page" hidden={page !== 'rescuers'}>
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
          </div>
        )}
        {seen.has('evidence') && (
          <div className="page" hidden={page !== 'evidence'}>
            <Evidence />
            <Economics />
          </div>
        )}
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
            This is a working demonstration built for the PetFinder.my AI Fur Good challenge. The six
            rescues, their rescuers and the three brand partners (PawsVet Clinic, KibbleCare MY,
            FurShield MY) are made up, the portraits are AI-generated, and no payment is taken.
          </p>
          <p>
            Pets you add stay on this device and in the links you share. The 14,993 dots, backtests
            and browser models come from datasets PetFinder.my published on Kaggle. Nothing is
            collected from the live site.
          </p>
        </div>
      </footer>
    </>
  );
}
