import { useEffect, useState } from 'react';
import type { AnalyzedPetPhoto } from '../lib/imageBrowser';
import type { PetLook } from '../lib/twinModel';
import { FAULT_TEXT, onModelProgress, PHOTO_MODEL, readPhoto, scoreThird } from '../lib/photoModel';

const RUNTIME_MB = 4; // the wasm runtime, compressed
export const DOWNLOAD_MB = Math.round(PHOTO_MODEL.bytes / 1e6) + RUNTIME_MB;

export const THIRDS = [
  { name: 'Easy to scroll past', advice: 'A new photo could help. Start with any tips marked below.' },
  { name: 'Middle of the pack', advice: 'A solid photo. Any tips marked below could lift it.' },
  { name: 'Likely to stand out', advice: 'Lead with this one.' },
];

type State =
  | { step: 'idle' | 'failed' }
  | { step: 'loading'; loaded: number }
  | { step: 'done'; third: number }
  | { step: 'spoiled'; fault: string };

export function wantsLessData() {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  return connection?.saveData === true;
}

/** Remount per photo (key it), so a slow answer can't land on the next photo. */
export function PhotoAppeal({ photo, onLook, onBusy }: {
  photo: AnalyzedPetPhoto;
  onLook: (look: PetLook) => void;
  /** Whether a better twin may still be on its way. */
  onBusy: (busy: boolean) => void;
}) {
  const [state, setState] = useState<State>({ step: 'idle' });
  // Visitors who add a photo asked for a reading. Samples and data-saver wait for a tap.
  const [asked, setAsked] = useState(() => !photo.samplePetId && !wantsLessData());

  useEffect(() => {
    if (!asked) return;
    let gone = false;
    onBusy(true);
    setState({ step: 'loading', loaded: 0 });
    const stop = onModelProgress((loaded) => {
      if (!gone) setState({ step: 'loading', loaded });
    });
    readPhoto(photo.previewUrl)
      .then(({ score, fault, look }) => {
        if (gone) return;
        onLook(look);
        onBusy(false);
        setState(fault ? { step: 'spoiled', fault } : { step: 'done', third: scoreThird(score) });
      })
      .catch(() => {
        if (gone) return;
        onBusy(false);
        setState({ step: 'failed' });
        setAsked(false);
      })
      .finally(stop);
    return () => {
      gone = true;
      stop();
      onBusy(false);
    };
  }, [asked, photo.previewUrl, onLook, onBusy]);

  const third = state.step === 'done' ? state.third : -1;
  return (
    <div className="appeal">
      <h3>Will this photo stand out?</h3>
      <ol className="appeal-scale" aria-hidden="true">
        {THIRDS.map((t, i) => (
          <li key={t.name} className={i === third ? 'on' : ''}>
            {t.name}
          </li>
        ))}
      </ol>
      <div className="appeal-say" role="status">
        {state.step === 'done' && (
          <>
            <p>
              <strong>{THIRDS[third].name}.</strong> {THIRDS[third].advice}
            </p>
            <p className="fine">
              A rough guide to the photo, not the pet. In testing,{' '}
              {Math.round(PHOTO_MODEL.topQuarterShare[third] * 100)}% of photos with this reading
              were among the most popular quarter.
            </p>
          </>
        )}
        {state.step === 'spoiled' && (
          <>
            <p>
              <strong>{FAULT_TEXT[state.fault].name}.</strong> {FAULT_TEXT[state.fault].advice}
            </p>
            <p className="fine">
              We don’t guess how appealing a photo is when something seems wrong with it. This check
              can be mistaken, so trust your eyes.
            </p>
          </>
        )}
        {state.step === 'loading' && (
          <p>
            {state.loaded > 0 && state.loaded < PHOTO_MODEL.bytes
              ? `Getting the photo model, ${Math.round((state.loaded / PHOTO_MODEL.bytes) * 100)}%`
              : 'Reading the photo…'}
          </p>
        )}
        {state.step === 'failed' && (
          <p>The photo model didn’t load. The checks below still work.</p>
        )}
      </div>
      {(state.step === 'idle' || state.step === 'failed') && !asked && (
        <div className="appeal-ask">
          <button type="button" className="btn btn-blue" onClick={() => setAsked(true)}>
            {state.step === 'failed' ? 'Try again' : `Read ${photo.samplePetId ? `${photo.label}’s` : 'my'} photo`}
          </button>
          <p className="fine">
            Downloads about {DOWNLOAD_MB} MB the first time. The photo stays on your device.
          </p>
        </div>
      )}
    </div>
  );
}
