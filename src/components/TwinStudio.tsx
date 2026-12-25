import { useState } from 'react';
import { Camera, Check, ChevronDown, Heart, Lightbulb } from 'lucide-react';
import type { Species, TwinMatch } from '../types';
import { type AnalyzedPetPhoto, SAMPLE_PHOTOS } from '../lib/imageBrowser';
import { waitChance } from '../lib/waitModel';
import { type PetLook, sees } from '../lib/twinModel';
import { PhotoAppeal } from './PhotoAppeal';
import { WhatsApp } from './ShareButton';
import { twinMessage, twinPath } from '../lib/share';
import { TwinMorph } from './TwinMorph';

interface TwinStudioProps {
  photo: AnalyzedPetPhoto;
  /** What the photo model saw; empty until it has run. */
  look?: PetLook | null;
  /** The photo model is still working, so the twin may change. */
  checking: boolean;
  onLook: (look: PetLook) => void;
  onChecking: (busy: boolean) => void;
  species: Species | 'all';
  matches: TwinMatch[];
  active: TwinMatch;
  error: string | null;
  loading: boolean;
  onAddPhoto: () => void;
  onDropFile: (file: File) => void;
  onSample: (photo: AnalyzedPetPhoto) => void;
  onSpecies: (s: Species | 'all') => void;
  onPick: (petId: string) => void;
  onSponsor: (petId: string) => void;
}

/** Phones start with the photo tips folded away, unless the visitor's own photo has one. */
const ROOMY = window.matchMedia('(min-width: 561px)').matches;

function describe(look: PetLook) {
  const { species, colours } = sees(look);
  return `A ${species}${colours.length ? `, ${new Intl.ListFormat('en').format(colours)} in the coat` : ''}`;
}

export function ageText(months: number) {
  if (months < 24) return `${months} ${months === 1 ? 'month' : 'months'}`;
  const years = Math.floor(months / 12);
  return `${years} years`;
}

export function TwinStudio(props: TwinStudioProps) {
  const { photo, species, matches, active, error, loading } = props;
  const [dragging, setDragging] = useState(false);
  const { pet } = active;
  const passed = photo.analysis.tips.filter((t) => t.passed).length;
  const allGood = passed === photo.analysis.tips.length;

  return (
    <section className="band paper" id="twin" aria-labelledby="twin-title">
      <div
        className={`studio ${dragging ? 'is-dragging' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files[0];
          if (file) props.onDropFile(file);
        }}
      >
        <header className="studio-head">
          <h2 id="twin-title">Watch your pet turn into their twin</h2>
          <p>
            The same pixels, rearranged. Drag the slider to go back and forth, or add your own photo.
          </p>
        </header>

        <div className="studio-left">
          <TwinMorph
            fromUrl={photo.previewUrl}
            fromName={photo.label}
            toUrl={pet.photoUrl ?? ''}
            toName={pet.name}
          />
          <div className="picker">
            <button
              type="button"
              className="btn btn-blue"
              onClick={props.onAddPhoto}
              disabled={loading}
            >
              <Camera size={18} aria-hidden="true" />
              {loading ? 'Reading photo…' : 'Add my pet’s photo'}
            </button>
            <div className="thumbs" role="group" aria-label="Sample pets">
              <span>or use</span>
              {SAMPLE_PHOTOS.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  aria-pressed={photo === s}
                  onClick={() => props.onSample(s)}
                >
                  <img src={s.previewUrl} alt="" width={40} height={40} />
                  {s.label}
                </button>
              ))}
            </div>
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </div>

        <div className="studio-right">
          <article className="ticket" key={pet.id} aria-live="polite">
            <div className="ticket-stub">
              <strong>{pet.daysWaiting}</strong>
              <span>days waiting</span>
            </div>
            <div className="ticket-body">
              <h3>{pet.name}</h3>
              <p className="fine">
                {pet.breed}, {ageText(pet.ageMonths)}, {pet.state}
              </p>
              <p>{pet.story}</p>
              <dl className="facts">
                <div>
                  <dt>{photo.samplePetId ? `What the model sees in ${photo.label}’s photo` : 'What the model sees in your photo'}</dt>
                  <dd className="seen">
                    {props.look ? describe(props.look) : props.checking ? 'Still looking…' : 'Not read yet'}
                  </dd>
                </div>
                <div>
                  <dt>Chance of a wait over 100 days, estimated from the first listing</dt>
                  <dd>{Math.round(waitChance(pet) * 100)}%</dd>
                </div>
              </dl>
              <div className="actions">
                <button
                  type="button"
                  className="btn btn-main"
                  onClick={() => props.onSponsor(pet.id)}
                >
                  <Heart size={18} aria-hidden="true" /> Help {pet.name}
                </button>
                {!pet.id.startsWith('own-') && (
                  <WhatsApp message={twinMessage(photo.samplePetId ? photo.label : null, pet)} path={twinPath(pet.id)} />
                )}
              </div>
            </div>
          </article>

          <div className="others">
            <div className="others-head">
              <h3>Other close matches</h3>
              <div className="seg" role="group" aria-label="Show">
                {(['all', 'dog', 'cat'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={species === s}
                    onClick={() => props.onSpecies(s)}
                  >
                    {s === 'all' ? 'All' : s === 'dog' ? 'Dogs' : 'Cats'}
                  </button>
                ))}
              </div>
            </div>
            <div className="thumbs">
              {matches.map((m) => (
                <button
                  key={m.pet.id}
                  type="button"
                  aria-pressed={m.pet.id === pet.id}
                  onClick={() => props.onPick(m.pet.id)}
                >
                  <img src={m.pet.photoUrl} alt="" width={40} height={40} />
                  {m.pet.name}
                </button>
              ))}
            </div>
            <p className="fine">
              {props.look
                ? 'Ranked by what the photo model sees. With 50 or more pets, those likely to wait longest would also move up.'
                : props.checking
                  ? 'Matched by photo colour for now. A closer twin may appear once your photo has been read.'
                  : 'Matched by photo colour only. Read the photo below to find a closer twin.'}
            </p>
          </div>
        </div>

        <PhotoAppeal key={photo.previewUrl} photo={photo} onLook={props.onLook} onBusy={props.onChecking} />

        <details className="checks" open={ROOMY || (!photo.samplePetId && !allGood)}>
          <summary>
            <h3>
              Photo check: {passed} of {photo.analysis.tips.length} good
            </h3>
            <ChevronDown size={24} aria-hidden="true" />
          </summary>
          <ul>
            {photo.analysis.tips.map((t) => (
              <li key={t.key} className={t.passed ? 'ok' : 'todo'}>
                {t.passed ? (
                  <Check size={20} aria-label="Good" />
                ) : (
                  <Lightbulb size={20} aria-label="Could be better" />
                )}
                <span>
                  <strong>{t.label}</strong>
                  {t.message}
                </span>
              </li>
            ))}
          </ul>
        </details>
      </div>
    </section>
  );
}
