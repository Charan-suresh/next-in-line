import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Heart } from 'lucide-react';
import { SHELTER_PETS } from '../data/shelterPets';
import { type AnalyzedPetPhoto, analyzeUploadedFile, SAMPLE_PHOTOS } from '../lib/imageBrowser';
import { onModelProgress, PHOTO_MODEL, readPhoto } from '../lib/photoModel';
import { rankTwins } from '../lib/scoring';
import type { PetLook } from '../lib/twinModel';
import { DOWNLOAD_MB, wantsLessData } from './PhotoAppeal';

export const TWIN_WIDGET = { width: 340, height: 460 };

/** 'colour' means the photo model hasn't read this photo: it failed, or the visitor is saving data. */
type Reading = { step: 'reading'; loaded: number } | { step: 'colour'; failed: boolean } | { step: 'read'; look: PetLook };

function Finder({ photo, onAgain }: { photo: AnalyzedPetPhoto; onAgain: () => void }) {
  const known = photo.samplePetId ? SHELTER_PETS.find((p) => p.id === photo.samplePetId)?.look : undefined;
  const [reading, setReading] = useState<Reading>(() =>
    known
      ? { step: 'read', look: known }
      : wantsLessData()
        ? { step: 'colour', failed: false }
        : { step: 'reading', loaded: 0 },
  );
  const busy = reading.step === 'reading';

  useEffect(() => {
    if (!busy) return;
    let gone = false;
    const stop = onModelProgress((loaded) => {
      if (!gone) setReading({ step: 'reading', loaded });
    });
    readPhoto(photo.previewUrl)
      .then(
        ({ look }) => {
          if (!gone) setReading({ step: 'read', look });
        },
        () => {
          if (!gone) setReading({ step: 'colour', failed: true });
        },
      )
      .finally(stop);
    return () => {
      gone = true;
      stop();
    };
  }, [busy, photo.previewUrl]);

  const look = reading.step === 'read' ? reading.look : null;
  const twin = useMemo(
    () =>
      busy
        ? null
        : rankTwins(
            { features: photo.analysis.features, look },
            'all',
            SHELTER_PETS.filter((p) => p.id !== photo.samplePetId),
          )[0].pet,
    [busy, look, photo],
  );
  const whose = photo.samplePetId ? `${photo.label}’s` : 'your pet’s';

  return (
    <>
      <div className="finder-face">
        <img src={photo.previewUrl} alt={photo.samplePetId ? photo.label : 'Your pet'} />
        {twin ? <img key={twin.id} src={twin.photoUrl} alt={twin.name} /> : <span />}
      </div>
      <div className="finder-say">
        <div role="status">
          {twin ? (
            <>
              <h1>{twin.name} is {whose} twin</h1>
              <p>
                {twin.name} has waited {twin.daysWaiting} days for a home.
                {reading.step === 'colour' && ' Matched by photo colour only.'}
              </p>
            </>
          ) : (
            <>
              <h1>Finding {whose} twin</h1>
              <p>
                {reading.step === 'reading' && reading.loaded > 0 && reading.loaded < PHOTO_MODEL.bytes
                  ? `Getting the photo model, ${Math.round((reading.loaded / PHOTO_MODEL.bytes) * 100)}%`
                  : 'Reading the photo…'}
              </p>
            </>
          )}
        </div>
        {twin && (
          <a className="btn btn-main" href={`/?pet=${twin.id}#help`} target="_blank" rel="noopener">
            <Heart size={18} aria-hidden="true" /> Help {twin.name}
          </a>
        )}
        <div className="finder-more">
          {reading.step === 'colour' && (
            <button type="button" onClick={() => setReading({ step: 'reading', loaded: 0 })}>
              {reading.failed ? 'Try again' : `Look closer (${DOWNLOAD_MB} MB)`}
            </button>
          )}
          <button type="button" onClick={onAgain}>Use another photo</button>
        </div>
      </div>
    </>
  );
}

/** What `/?embed=twin` renders inside another site's iframe: photo in, twin out, then our giving page. */
export function TwinWidget() {
  const [photo, setPhoto] = useState<AnalyzedPetPhoto | null>(null);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <main className="finder">
      <input
        ref={fileRef}
        id="finder-photo"
        type="file"
        accept="image/*"
        aria-label="Your pet’s photo"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          setError('');
          analyzeUploadedFile(file, 'dog').then(setPhoto, (err: Error) => setError(err.message));
        }}
      />
      {photo ? (
        <Finder key={photo.previewUrl} photo={photo} onAgain={() => setPhoto(null)} />
      ) : (
        <>
          <div className="finder-face">
            <img src="/pets/kopi.jpg" alt="" />
            <img src="/pets/tehtarik.jpg" alt="" />
          </div>
          <div className="finder-say">
            <h1>Which rescue looks like your pet?</h1>
            <button type="button" className="btn btn-main" onClick={() => fileRef.current?.click()}>
              <Camera size={18} aria-hidden="true" /> Add my pet’s photo
            </button>
            {error ? (
              <p className="error" role="alert">{error}</p>
            ) : (
              <p className="fine">
                Your photo stays on your device. The first one downloads about {DOWNLOAD_MB} MB.
              </p>
            )}
            <div className="finder-more">
              <span>No photo?</span>
              {SAMPLE_PHOTOS.slice(0, 2).map((s) => (
                <button key={s.label} type="button" onClick={() => setPhoto(s)}>Try {s.label}</button>
              ))}
            </div>
          </div>
        </>
      )}
    </main>
  );
}
