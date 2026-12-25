import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ImagePlus, X } from 'lucide-react';
import { prefersReducedMotion } from '../lib/dotField';
import { analyzeUploadedFile } from '../lib/imageBrowser';
import { FAULT_TEXT, onModelProgress, PHOTO_MODEL, readPhoto, scoreThird } from '../lib/photoModel';
import { smallCopy } from '../lib/petPhoto';
import { byAppeal, tiedForLead } from '../lib/photoOrder';
import { sampleSet } from '../lib/samplePhotos';
import { DOWNLOAD_MB, THIRDS } from './PhotoAppeal';

const MAX = 8;
const SAMPLE_URL = '/pets/kopi.jpg';
const { closeCall, pickFrom, pickScore, randomScore } = PHOTO_MODEL.picking;

interface Shot {
  id: number;
  name: string;
  preview: string;
  fault: string | null;
  score: number;
}

type Waiting = Omit<Shot, 'score'> & { score: number | null };

/** Slides each photo from its old place to its new one when the order changes. */
function useSlide(order: string) {
  const ref = useRef<HTMLOListElement>(null);
  const places = useRef(new Map<string, DOMRect>());
  useLayoutEffect(() => {
    const still = prefersReducedMotion();
    const before = places.current;
    const now = new Map<string, DOMRect>();
    const origin = ref.current?.getBoundingClientRect();
    for (const el of ref.current?.querySelectorAll<HTMLElement>('[data-id]') ?? []) {
      const r = el.getBoundingClientRect();
      const at = new DOMRect(r.x - origin!.x, r.y - origin!.y, r.width, r.height);
      const id = el.dataset.id!;
      const old = before.get(id);
      now.set(id, at);
      if (!old || still || !at.width) continue;
      el.animate(
        [
          {
            transformOrigin: '0 0',
            transform: `translate(${old.x - at.x}px, ${old.y - at.y}px) scale(${old.width / at.width})`,
          },
          { transformOrigin: '0 0', transform: 'none' },
        ],
        { duration: 700, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
      );
    }
    places.current = now;
  }, [order]);
  return ref;
}

/** `onUse` gets the photos in the order shown, for the pet's page. */
export function PhotoPicker({ onUse }: { onUse: (previews: string[]) => void }) {
  const [shots, setShots] = useState<Waiting[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const [reading, setReading] = useState<{ done: number; of: number } | null>(null);
  const [loaded, setLoaded] = useState(0);
  const [modelFailed, setModelFailed] = useState(false);
  const [isSample, setIsSample] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const nextId = useRef(0);
  /** Goes up when the visitor starts again, so a slow read can't add to the new set. */
  const run = useRef(0);

  useEffect(() => onModelProgress(setLoaded), []);
  useEffect(
    () => () => {
      run.current += 1;
    },
    [],
  );

  function clear() {
    run.current += 1;
    setShots([]);
    setProblems([]);
    setReading(null);
    setModelFailed(false);
    setIsSample(false);
  }

  async function add(files: File[], sample = false) {
    if (reading || !files.length) return;
    const mine = ++run.current;
    const current = () => run.current === mine;
    // Never rank a visitor's photos against the sample ones.
    const kept = sample || isSample ? [] : shots;
    const room = MAX - kept.length;
    const batch = files.slice(0, room);
    const trouble =
      files.length > room ? [`Only ${MAX} photos fit, so ${files.length - room} were left out.`] : [];

    setShots(kept);
    setIsSample(sample);
    setProblems(trouble);
    setModelFailed(false);
    setReading({ done: 0, of: batch.length });
    let broken = false;
    // One at a time, so a phone never holds several full-size photos at once.
    for (const [i, file] of batch.entries()) {
      let shot: Waiting | null = null;
      try {
        const { previewUrl } = await analyzeUploadedFile(file, 'dog');
        shot = {
          id: nextId.current++,
          name: file.name,
          preview: await smallCopy(previewUrl),
          fault: null,
          score: null,
        };
        const seen = shot;
        if (!current()) return;
        setShots((all) => [...all, seen]);
        const result = await readPhoto(previewUrl);
        if (!current()) return;
        setShots((all) => all.map((s) => (s.id === seen.id ? { ...s, ...result } : s)));
      } catch (e) {
        if (!current()) return;
        if (shot) {
          broken = true;
          break;
        }
        const why = e instanceof Error ? e.message : 'We could not read that photo.';
        setProblems((all) => [...all, `${file.name}: ${why}`]);
      }
      setReading({ done: i + 1, of: batch.length });
    }
    setModelFailed(broken);
    setReading(null);
  }

  const read = shots.filter((s): s is Shot => s.score !== null);
  const ranked = !reading && !modelFailed && read.length === shots.length && shots.length > 1;
  const shown: Waiting[] = ranked ? byAppeal(read) : shots;
  const tied = ranked ? tiedForLead(read, closeCall) : 0;
  const listRef = useSlide(`${ranked}:${shown.map((s) => s.id).join()}`);

  const heading = reading
    ? loaded > 0 && loaded < PHOTO_MODEL.bytes
      ? `Getting the photo model, ${Math.round((loaded / PHOTO_MODEL.bytes) * 100)}%`
      : `Reading photo ${Math.min(reading.done + 1, reading.of)} of ${reading.of}…`
    : modelFailed
      ? 'The photo model didn’t load'
      : ranked && tied === 0
        ? 'None of these is ready to go first'
        : ranked && tied > 1
        ? `The first ${tied} are too close to call`
        : ranked
          ? 'Put this one first'
          : shots.length === 1
            ? 'Add another photo to compare'
            : '';
  const detail = modelFailed
    ? 'Check your connection, then start again.'
    : ranked && tied === 0
      ? 'Each one seems to have a problem. Try the tips below and take another.'
      : ranked && tied > 1
      ? 'Any of them would do well first. Pick the one that looks most like your pet.'
      : ranked
        ? THIRDS[scoreThird(shown[0].score!)].name === THIRDS[0].name
          ? 'It’s the strongest here, but all of these are easy to scroll past. A new photo could help.'
          : 'It’s the most likely of these to stop someone scrolling.'
        : '';

  const choose = () => fileRef.current?.click();
  return (
    <section className="band pine" id="rescuers" tabIndex={-1} aria-labelledby="picker-title">
      <div
        className={`shots-tool ${dragging ? 'is-dragging' : ''}`}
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
          void add([...e.dataTransfer.files]);
        }}
      >
        <div className="shots-copy">
          <h1 id="picker-title">For rescuers: start with the photos</h1>
          <p>
            Add up to {MAX} photos of one pet. We’ll put them in order, with the one most likely to
            catch an adopter’s eye at the front.
          </p>
          <div className="actions">
            <button
              type="button"
              className="btn btn-marigold"
              onClick={choose}
              disabled={Boolean(reading) || (!isSample && shots.length >= MAX)}
            >
              <ImagePlus size={20} aria-hidden="true" />
              {shots.length && !isSample ? 'Add more photos' : 'Add photos'}
            </button>
            {shots.length > 0 ? (
              <button type="button" className="btn btn-line" onClick={clear}>
                Start again
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-line"
                onClick={() =>
                  void sampleSet(SAMPLE_URL)
                    .then((files) => add(files, true))
                    .catch(() => setProblems(['The sample photos didn’t load.']))
                }
              >
                Try it with Kopi
              </button>
            )}
          </div>
          <input
            ref={fileRef}
            id="picker-files"
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = '';
              void add(files);
            }}
          />
          {problems.length > 0 && (
            <ul className="error" role="alert">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          <p className="fine">
            Photos stay on your device. The first use downloads about {DOWNLOAD_MB} MB.
          </p>
          {pickScore > 0 && <p className="fine">
            How good are the picks? Choosing from {pickFrom} listing photos in testing, the model’s
            pick averaged {pickScore.toFixed(0)} out of 100 for popularity, against{' '}
            {randomScore.toFixed(0)} for a random pick. Those were photos of different pets, so
            treat the order as advice. It moves blurry, dark and cut-off photos to the back, but it
            misses some, so check the first one yourself.
          </p>}
        </div>

        <div className="shots-out">
          <div className="shots-say" role="status">
            {heading && <h3>{heading}</h3>}
            {detail && <p>{detail}</p>}
          </div>
          {shots.length > 0 ? (
            <ol className={`shots ${ranked ? 'is-ranked' : ''}`} ref={listRef}>
              {shown.map((s, i) => (
                <li key={s.id} data-id={s.id} className={s.score === null ? 'is-reading' : ''}>
                  <img src={s.preview} alt={s.name} />
                  {ranked && <b aria-hidden="true">{i + 1}</b>}
                  {!reading && (
                    <button
                      type="button"
                      aria-label={`Remove ${s.name}`}
                      onClick={() => setShots((all) => all.filter((x) => x.id !== s.id))}
                    >
                      <X size={16} aria-hidden="true" />
                    </button>
                  )}
                  <div>
                    <strong>{s.name}</strong>
                    {!reading && s.score !== null && (
                      <span>{s.fault ? FAULT_TEXT[s.fault].name : THIRDS[scoreThird(s.score)].name}</span>
                    )}
                    {!reading && s.fault && <span className="shots-tip">{FAULT_TEXT[s.fault].advice}</span>}
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <button type="button" className="shots-empty" onClick={choose} disabled={Boolean(reading)}>
              <ImagePlus size={40} aria-hidden="true" />
              Drop photos here
            </button>
          )}
          {!reading && shots.length > 0 && (
            <button type="button" className="btn btn-marigold" onClick={() => onUse(shown.map((s) => s.preview))}>
              Make a page with {shots.length === 1 ? 'this photo' : 'these photos'}
            </button>
          )}
          {isSample && !reading && shots.length > 0 && (
            <p className="fine">Kopi’s demo photo, plus three copies we spoiled on purpose.</p>
          )}
        </div>
      </div>
    </section>
  );
}
