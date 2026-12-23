import { useState } from 'react';
import { Camera, Check, Heart, Lightbulb } from 'lucide-react';
import type { ColorFeatureVector, Species, TwinMatch } from '../types';
import { type AnalyzedPetPhoto, SAMPLE_PHOTOS } from '../lib/imageBrowser';
import { riskAtListing } from '../lib/scoring';
import { PhotoAppeal } from './PhotoAppeal';
import { TwinMorph } from './TwinMorph';

interface TwinStudioProps {
  photo: AnalyzedPetPhoto;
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

const meanColour = (f: ColorFeatureVector) =>
  `rgb(${[f.redMean, f.greenMean, f.blueMean].map((v) => Math.round(v * 255)).join(' ')})`;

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
            The same pixels, rearranged. Drag the slider to go back and forth, or drop your own
            photo here.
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
              className="btn btn-green"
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
                  <dt>Average photo colour</dt>
                  <dd className="swatches">
                    <i style={{ background: meanColour(photo.analysis.features) }} />
                    {photo.label}
                    <i style={{ background: meanColour(pet.features) }} />
                    {pet.name}
                  </dd>
                </div>
                <div>
                  <dt>Chance of a wait over 100 days, estimated from the first listing</dt>
                  <dd>{Math.round(riskAtListing(pet) * 100)}%</dd>
                </div>
              </dl>
              <button
                type="button"
                className="btn btn-marigold"
                onClick={() => props.onSponsor(pet.id)}
              >
                <Heart size={18} aria-hidden="true" /> Help {pet.name}
              </button>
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
              Ranked by photo colour and light, then nudged toward pets likely to wait longest.
            </p>
          </div>
        </div>

        <PhotoAppeal key={photo.previewUrl} photo={photo} />

        <div className="checks">
          <h3>
            Photo check: {passed} of {photo.analysis.tips.length} good
          </h3>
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
        </div>
      </div>
    </section>
  );
}
