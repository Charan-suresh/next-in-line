import { useEffect, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, ImagePlus, Plus, Share2, X } from 'lucide-react';
import { analyzeUploadedFile } from '../lib/imageBrowser';
import { COLOURS, isoDay, LIMITS, type Listing, packLink, parseListing, STATES, toPet } from '../lib/listing';
import { listingAlerts } from '../lib/listingAlerts';
import { rm } from '../lib/money';
import { buildPet, linkPhoto, smallCopy } from '../lib/petPhoto';
import { FamilyLinkCard } from './FamilyLink';
import type { OwnPet } from '../lib/saved';
import { photoModelReady, readPhoto } from '../lib/photoModel';
import type { PetLook } from '../lib/twinModel';
import { waitChance } from '../lib/waitModel';
import { WidgetCard } from './Embed';
import { DOWNLOAD_MB } from './PhotoAppeal';

interface Need {
  label: string;
  amountRm: string;
  goal: string;
}
type Draft = Omit<Listing, 'ageMonths' | 'feeRm' | 'photoCount' | 'needs'> & {
  years: string;
  months: string;
  feeRm: string;
  photoCount: string;
  mixed: boolean;
  needs: Need[];
};

/** The forecast works without these but is better with them. */
const OPTIONAL = [
  ['rescuerListings', 'Pets you’ve ever listed', [[0, 'Only this one'], [1, '2 to 9'], [2, '10 to 50'], [3, 'More than 50']]],
  ['fur', 'Fur', [[1, 'Short'], [2, 'Medium'], [3, 'Long']]],
  ['size', 'Grown-up size', [[1, 'Small'], [2, 'Medium'], [3, 'Large'], [4, 'Extra large']]],
] as const;

const FOOD: Need = { label: 'A week of food', amountRm: '10', goal: '4' };
const NO_COLOURS = {
  warmth: 0, brightness: 0, contrast: 0, saturation: 0, redMean: 0, greenMean: 0, blueMean: 0, sharpness: 0,
};

const blank = (): Draft => ({
  id: `own-${Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, '0')).join('')}`,
  name: '', species: 'dog', mixed: true, breed: '', years: '', months: '', gender: 'female',
  colour: 'Brown', state: 'Selangor', rescuer: '', story: '', vaccinated: false, dewormed: false,
  sterilized: false, health: 'healthy', feeRm: '0', since: isoDay(new Date()), photoCount: '1',
  needs: [FOOD],
});

const fromListing = ({ ageMonths, feeRm, photoCount, needs, ...rest }: Listing): Draft => ({
  ...rest,
  mixed: !rest.breed,
  years: String(Math.floor(ageMonths / 12)),
  months: String(ageMonths % 12),
  feeRm: String(feeRm),
  photoCount: String(photoCount),
  needs: needs.map((n) => ({ label: n.label, amountRm: String(n.amountRm), goal: String(n.goal) })),
});

const toListing = ({ years, months, mixed, needs, ...d }: Draft): Listing => ({
  ...d,
  breed: mixed ? '' : d.breed,
  ageMonths: Number(years) * 12 + Number(months),
  feeRm: Number(d.feeRm),
  photoCount: Math.max(1, Number(d.photoCount)),
  needs: needs.map((n) => ({ label: n.label, amountRm: Number(n.amountRm), goal: Number(n.goal) })),
});

/** The one change to the listing the wait model expects to help most. */
function forecast(d: Draft, look?: PetLook) {
  const pet = { ...toPet(toListing(d), '', NO_COLOURS), look };
  const inHundred = (o?: Parameters<typeof waitChance>[1]) => Math.round(waitChance(pet, o) * 100);
  const now = inHundred();
  const best = [
    { what: 'With three more photos', then: inHundred({ photoCount: pet.photoCount! + 3 }) },
    { what: 'With a longer story', then: inHundred({ longStory: true }) },
  ].sort((a, b) => a.then - b.then)[0];
  return { now, best: best.then < now ? best : null };
}

function Choice<T extends string>(props: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onPick: (v: T) => void;
}) {
  return (
    <div className="field-box">
      <span>{props.label}</span>
      <div className="seg" role="group" aria-label={props.label}>
        {props.options.map(([v, text]) => (
          <button key={v} type="button" aria-pressed={props.value === v} onClick={() => props.onPick(v)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

interface AddPetProps {
  own: OwnPet[];
  kept: boolean;
  /** Photos handed over from the picker, best first. */
  picked: string[];
  /** What the photo model saw, by photo. */
  looks: Record<string, PetLook>;
  onLook: (photo: string, look: PetLook) => void;
  onSave: (pet: OwnPet) => void;
  onHome: (id: string, home: boolean) => void;
  onRemove: (id: string) => void;
}

export function AddPet({ own, kept, picked, looks, onLook, onSave, onHome, onRemove }: AddPetProps) {
  const [draft, setDraft] = useState(blank);
  const [photos, setPhotos] = useState<string[]>([]);
  const [lead, setLead] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [doneId, setDoneId] = useState('');
  /** The adopted pet whose family's link is showing. */
  const [homeId, setHomeId] = useState('');
  /** Goes up each time the finished link should be brought into view. */
  const [shown, setShown] = useState(0);
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null);
  const [reading, setReading] = useState<'busy' | 'failed' | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const doneRef = useRef<HTMLDivElement>(null);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  function takePhotos(next: string[]) {
    setPhotos(next);
    setLead(0);
    setError('');
    set('photoCount', String(next.length));
  }
  useEffect(() => {
    if (picked.length) takePhotos(picked);
  }, [picked]);

  const leadPhoto = photos[lead];
  const latest = useRef(leadPhoto);
  latest.current = leadPhoto;
  async function readLead() {
    setReading('busy');
    try {
      onLook(leadPhoto, (await readPhoto(leadPhoto)).look);
      if (latest.current === leadPhoto) setReading(null);
    } catch {
      if (latest.current === leadPhoto) setReading('failed');
    }
  }
  useEffect(() => {
    setReading(null);
    if (leadPhoto && !looks[leadPhoto] && photoModelReady()) void readLead();
  }, [leadPhoto]);

  async function readFiles(files: File[]) {
    if (!files.length) return;
    setBusy(true);
    const next: string[] = [];
    let trouble = '';
    for (const file of files.slice(0, 8)) {
      try {
        next.push(await smallCopy((await analyzeUploadedFile(file, 'dog')).previewUrl));
      } catch (e) {
        trouble = `${file.name}: ${e instanceof Error ? e.message : 'We could not read that photo.'}`;
      }
    }
    if (next.length) takePhotos(next);
    setError(trouble);
    setBusy(false);
  }

  async function save() {
    if (busy) return;
    if (!photos[lead]) {
      setError('Add a photo first.');
      return;
    }
    const listing = parseListing(toListing(draft));
    if (!listing) {
      setError('Something is missing. Check the form and try again.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const photo = photos[lead];
      const [pet, small] = await Promise.all([buildPet(listing, photo), linkPhoto(photo)]);
      // The rescuer's own history is for their forecast, not for everyone with the link.
      const { rescuerListings: _, ...shared } = listing;
      onSave({ listing, photo, code: packLink(shared, small), pet });
      showLink(listing.id);
    } catch {
      setError('We couldn’t make the page from that photo. Try another one.');
    } finally {
      setBusy(false);
    }
  }

  function showLink(id: string) {
    setDoneId(id);
    setHomeId('');
    setCopied(null);
    setShown((n) => n + 1);
  }
  function showFamily(id: string) {
    setDoneId('');
    setHomeId(id);
  }
  useEffect(() => {
    if (!shown) return;
    doneRef.current?.focus({ preventScroll: true });
    doneRef.current?.scrollIntoView({ block: 'nearest' });
  }, [shown]);

  function load(next: Draft, nextPhotos: string[]) {
    setDraft(next);
    setPhotos(nextPhotos);
    setLead(0);
    setError('');
    setDoneId('');
    document.getElementById('add')?.scrollIntoView({ block: 'start' });
  }

  const done = own.find((o) => o.listing.id === doneId);
  const adopted = own.find((o) => o.home && o.listing.id === homeId);
  const editing = own.some((o) => o.listing.id === draft.id);
  const link = done ? `${window.location.origin}/#pet=${done.code}` : '';
  const hasAge = draft.years !== '' || draft.months !== '';
  const outlook = hasAge && draft.story.trim() ? forecast(draft, looks[leadPhoto]) : null;
  const alerts = listingAlerts({
    name: draft.name,
    species: draft.species,
    mixed: draft.mixed,
    ageMonths: Number(draft.years) * 12 + Number(draft.months),
    feeRm: Number(draft.feeRm) || 0,
    state: draft.state,
    story: draft.story,
  });
  const total = draft.needs.reduce((s, n) => s + Number(n.amountRm) * Number(n.goal), 0);
  const ideas: Need[] = [
    { on: !draft.sterilized, label: 'Sterilising', amountRm: '25', goal: '6' },
    { on: !draft.vaccinated, label: 'Vaccinations', amountRm: '20', goal: '4' },
    { on: !draft.dewormed, label: 'Deworming', amountRm: '10', goal: '2' },
    { on: draft.health !== 'healthy', label: 'Vet visit', amountRm: '30', goal: '4' },
  ].filter((n) => n.on && !draft.needs.some((x) => x.label === n.label));

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied('yes');
      window.setTimeout(() => setCopied(null), 2500);
    } catch {
      setCopied('failed');
    }
  }

  const need = (i: number, change: Partial<Need>) =>
    set('needs', draft.needs.map((n, j) => (j === i ? { ...n, ...change } : n)));

  return (
    <section className="band sky" id="add" aria-labelledby="add-title">
      <header className="head">
        <h2 id="add-title">Then give your pet a page</h2>
        <p>
          Fill this in once and you get a page people can give through. Share the link anywhere, or
          put the card on your own site.
        </p>
      </header>
      <div className="add">
        <form
          key={draft.id}
          className="add-form"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <fieldset>
            <legend>Photo</legend>
            <div className="add-photos">
              {photos.map((p, i) => (
                <button
                  key={p.slice(-40) + i}
                  type="button"
                  aria-pressed={i === lead}
                  aria-label={`Use photo ${i + 1} on the page`}
                  onClick={() => setLead(i)}
                >
                  <img src={p} alt="" />
                </button>
              ))}
              <button type="button" className="add-photo" onClick={() => fileRef.current?.click()} disabled={busy}>
                <ImagePlus size={26} aria-hidden="true" />
                {photos.length ? 'Change' : 'Add a photo'}
              </button>
            </div>
            {photos.length > 1 && <p className="fine">Tap the one to show on the page.</p>}
            <input
              ref={fileRef}
              id="add-files"
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                const files = [...(e.target.files ?? [])];
                e.target.value = '';
                void readFiles(files);
              }}
            />
          </fieldset>

          <fieldset>
            <legend>About your pet</legend>
            <div className="add-grid">
              <label className="field-box" htmlFor="add-name">
                <span>Name</span>
                <input id="add-name" required pattern=".*\S.*" maxLength={LIMITS.name} value={draft.name} autoComplete="off" onChange={(e) => set('name', e.target.value)} />
              </label>
              <Choice label="Dog or cat" value={draft.species} options={[['dog', 'Dog'], ['cat', 'Cat']]} onPick={(v) => set('species', v)} />
              <div className="field-box">
                <span>Age</span>
                <div className="add-pair">
                  <label htmlFor="add-years">
                    <input id="add-years" type="number" inputMode="numeric" required={draft.months === ''} min={0} max={24} value={draft.years} onChange={(e) => set('years', e.target.value)} /> years
                  </label>
                  <label htmlFor="add-months">
                    <input id="add-months" type="number" inputMode="numeric" min={0} max={11} value={draft.months} onChange={(e) => set('months', e.target.value)} /> months
                  </label>
                </div>
              </div>
              <Choice label="Sex" value={draft.gender} options={[['female', 'Female'], ['male', 'Male']]} onPick={(v) => set('gender', v)} />
              <Choice label="Breed" value={draft.mixed ? 'mixed' : 'known'} options={[['mixed', 'Mixed or local'], ['known', 'A breed']]} onPick={(v) => set('mixed', v === 'mixed')} />
              {!draft.mixed && (
                <label className="field-box" htmlFor="add-breed">
                  <span>Which breed?</span>
                  <input id="add-breed" required pattern=".*\S.*" maxLength={LIMITS.breed} value={draft.breed} onChange={(e) => set('breed', e.target.value)} />
                </label>
              )}
              <label className="field-box" htmlFor="add-colour">
                <span>Main colour</span>
                <select id="add-colour" value={draft.colour} onChange={(e) => set('colour', e.target.value)}>
                  {COLOURS.map((c) => <option key={c}>{c}</option>)}
                </select>
              </label>
              <label className="field-box" htmlFor="add-since">
                <span>Looking for a home since</span>
                <input id="add-since" type="date" required min="1990-01-01" max={isoDay(new Date())} value={draft.since} onChange={(e) => set('since', e.target.value)} />
              </label>
              <label className="field-box" htmlFor="add-rescuer">
                <span>Your name or your shelter’s</span>
                <input id="add-rescuer" required pattern=".*\S.*" maxLength={LIMITS.rescuer} value={draft.rescuer} onChange={(e) => set('rescuer', e.target.value)} />
              </label>
              <label className="field-box" htmlFor="add-state">
                <span>State</span>
                <select id="add-state" value={draft.state} onChange={(e) => set('state', e.target.value)}>
                  {STATES.map((s) => <option key={s}>{s}</option>)}
                </select>
              </label>
              <label className="field-box" htmlFor="add-fee">
                <span>Adoption fee, RM</span>
                <input id="add-fee" type="number" inputMode="numeric" required min={0} max={LIMITS.fee} value={draft.feeRm} onChange={(e) => set('feeRm', e.target.value)} />
              </label>
              <label className="field-box" htmlFor="add-count">
                <span>Photos on the adoption listing</span>
                <input id="add-count" type="number" inputMode="numeric" required min={1} max={LIMITS.photos} value={draft.photoCount} onChange={(e) => set('photoCount', e.target.value)} />
              </label>
              {OPTIONAL.map(([key, label, options]) => (
                <label key={key} className="field-box" htmlFor={`add-${key}`}>
                  <span>{label}, optional</span>
                  <select id={`add-${key}`} value={draft[key] ?? ''} onChange={(e) => set(key, e.target.value === '' ? undefined : Number(e.target.value))}>
                    <option value="">Skip</option>
                    {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
                  </select>
                </label>
              ))}
            </div>
            <label className="field-box" htmlFor="add-story">
              <span>Story</span>
              <textarea id="add-story" required rows={4} maxLength={LIMITS.story} value={draft.story} placeholder="Where you found them, what they love, who they’d suit" onChange={(e) => set('story', e.target.value)} />
            </label>
            <p className="fine">Leave out phone numbers and addresses. Anyone with the link can read this.</p>
          </fieldset>

          <fieldset>
            <legend>Health</legend>
            <div className="add-checks">
              {([['vaccinated', 'Vaccinated'], ['dewormed', 'Dewormed'], ['sterilized', 'Sterilised']] as const).map(([key, text]) => (
                <label key={key} className="check" htmlFor={`add-${key}`}>
                  <input id={`add-${key}`} type="checkbox" checked={draft[key]} onChange={(e) => set(key, e.target.checked)} />
                  {text}
                </label>
              ))}
            </div>
            <Choice label="Condition" value={draft.health} options={[['healthy', 'Healthy'], ['minor_injury', 'Healing'], ['special_needs', 'Needs care']]} onPick={(v) => set('health', v)} />
          </fieldset>

          <fieldset>
            <legend>What should people pay for?</legend>
            <ul className="add-needs">
              {draft.needs.map((n, i) => (
                <li key={i}>
                  <label className="field-box" htmlFor={`need-label-${i}`}>
                    <span>What for</span>
                    <input id={`need-label-${i}`} required pattern=".*\S.*" maxLength={LIMITS.need} value={n.label} onChange={(e) => need(i, { label: e.target.value })} />
                  </label>
                  <label className="field-box" htmlFor={`need-amount-${i}`}>
                    <span>RM each</span>
                    <input id={`need-amount-${i}`} type="number" inputMode="numeric" required min={1} max={LIMITS.amount} value={n.amountRm} onChange={(e) => need(i, { amountRm: e.target.value })} />
                  </label>
                  <label className="field-box" htmlFor={`need-goal-${i}`}>
                    <span>How many</span>
                    <input id={`need-goal-${i}`} type="number" inputMode="numeric" required min={1} max={LIMITS.goal} value={n.goal} onChange={(e) => need(i, { goal: e.target.value })} />
                  </label>
                  <button type="button" aria-label={`Remove ${n.label || 'this need'}`} disabled={draft.needs.length === 1} onClick={() => set('needs', draft.needs.filter((_, j) => j !== i))}>
                    <X size={18} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
            {draft.needs.length < LIMITS.needs && (
              <div className="thumbs add-ideas">
                {[...ideas, { label: '', amountRm: '10', goal: '1' }].map((n) => (
                  <button key={n.label} type="button" onClick={() => set('needs', [...draft.needs, { label: n.label, amountRm: n.amountRm, goal: n.goal }])}>
                    <Plus size={16} aria-hidden="true" /> {n.label || 'Something else'}
                  </button>
                ))}
              </div>
            )}
            <p>
              Fully funded, that’s <strong>{rm(total)}</strong> before payment fees.
            </p>
          </fieldset>

          {error && <p className="error" role="alert">{error}</p>}
          <button type="submit" className="btn btn-blue btn-wide" disabled={busy}>
            {busy ? 'Working…' : editing ? 'Update the page' : 'Make the page'}
          </button>
        </form>

        <aside className="add-side">
          {adopted && <FamilyLinkCard key={adopted.listing.id} home={adopted} own={own} />}
          {done && (
            <div className="add-done" ref={doneRef} tabIndex={-1} role="status">
              <h3>{done.listing.name}’s page is ready</h3>
              <WidgetCard pet={done.pet} href={link} />
              <div className="actions">
                <button type="button" className="btn btn-main" onClick={copy}>
                  {copied === 'yes' ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
                  {copied === 'yes' ? 'Copied' : 'Copy link'}
                </button>
                {'share' in navigator && (
                  <button
                    type="button"
                    className="btn btn-line"
                    onClick={() => void navigator.share({ title: `Help ${done.listing.name}`, url: link }).catch(() => undefined)}
                  >
                    <Share2 size={18} aria-hidden="true" /> Share
                  </button>
                )}
                <a className="btn btn-line" href={link} target="_blank" rel="noopener">
                  <ExternalLink size={18} aria-hidden="true" /> Open page
                </a>
              </div>
              {copied === 'failed' && (
                <label className="field-box" htmlFor="own-link">
                  <span>Your browser blocked copying. Select this and copy it:</span>
                  <input id="own-link" readOnly value={link} onFocus={(e) => e.target.select()} />
                </label>
              )}
              <p className="fine">
                The whole page travels inside the link, photo included, so the link is long. If you
                change the page, send the new link: old ones keep the old version.
              </p>
              {!kept && <p className="fine">This browser couldn’t save your pet, so copy the link before you leave.</p>}
            </div>
          )}
          <div className="add-outlook">
            <h3>How long might they wait?</h3>
            {outlook ? (
              <>
                <p>
                  <strong>{outlook.now} in 100</strong> pets like {draft.name.trim() || 'yours'} would
                  still be waiting after 100 days, our model expects.
                </p>
                {outlook.best && (
                  <p>
                    {outlook.best.what}, it expects {outlook.best.then}. Your own result may not change that much.
                  </p>
                )}
                {leadPhoto && !looks[leadPhoto] && (
                  <div className="add-read">
                    <button type="button" className="btn btn-line" disabled={reading === 'busy'} onClick={() => void readLead()}>
                      {reading === 'busy' ? 'Reading the photo…' : reading === 'failed' ? 'Try the photo again' : 'Use the photo too'}
                    </button>
                    <p className="fine" role="status">
                      {reading === 'failed'
                        ? 'The photo model didn’t load. The forecast above still works without it.'
                        : `Makes the forecast more accurate. Downloads about ${DOWNLOAD_MB} MB the first time, and the photo stays on your device.`}
                    </p>
                  </div>
                )}
                {looks[leadPhoto] && (
                  <p className="fine">
                    This includes what the photo shows. If another photo gives a lower number, that
                    doesn’t mean it will find your pet a home sooner.
                  </p>
                )}
                <p className="fine">
                  A pattern in past PetFinder.my listings, not a promise.{' '}
                  {draft.rescuerListings === undefined &&
                    'People listing their first pet often wait longer than this, so tell us how many you’ve listed for a better estimate. '}
                  The forecast stays with you and isn’t shown on the page.
                </p>
              </>
            ) : (
              <p>Add an age and a story to see what our model expects.</p>
            )}
            {alerts.length > 0 && (
              <ul className="alerts-list" aria-label="Data-backed listing checks">
                {alerts.map((a) => (
                  <li key={a.id}>
                    <strong>{a.title}</strong>
                    <span>{a.detail}</span>
                    <em>{a.action}</em>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {own.length > 0 && (
            <div className="add-own">
              <h3>Your pets on this device</h3>
              <p className="fine">When one is adopted, tap “Adopted!” for a link to send the family.</p>
              <ul>
                {own.map((o) => (
                  <li key={o.listing.id}>
                    <img src={o.photo} alt="" />
                    <strong>{o.listing.name}{o.home && ', home'}</strong>
                    {o.home ? (
                      <>
                        <button type="button" onClick={() => showFamily(o.listing.id)}>Family’s link</button>
                        <button type="button" onClick={() => onHome(o.listing.id, false)}>Undo</button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onHome(o.listing.id, true);
                            showFamily(o.listing.id);
                          }}
                        >
                          Adopted!
                        </button>
                        <button type="button" onClick={() => load(fromListing(o.listing), [o.photo])}>Edit</button>
                        <button type="button" onClick={() => showLink(o.listing.id)}>Link</button>
                      </>
                    )}
                    <button
                      type="button"
                      aria-label={`Remove ${o.listing.name}`}
                      onClick={() => {
                        if (window.confirm(`Remove ${o.listing.name} from this device? Links you’ve shared will keep working.`)) onRemove(o.listing.id);
                      }}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
              {editing && (
                <button type="button" className="btn btn-line" onClick={() => load(blank(), [])}>
                  <Plus size={18} aria-hidden="true" /> Add another pet
                </button>
              )}
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
