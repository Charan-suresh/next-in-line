import { Camera } from 'lucide-react';
import { useRef } from 'react';
import { columnsFor } from '../lib/petField';
import { HeroField } from './HeroField';

const pct = (n: number) => `${Math.round(n * 100)}%`;
const wait = columnsFor('wait');
const photos = columnsFor('photos');
const rescuers = columnsFor('rescuer');
const last = <T,>(items: T[]) => items[items.length - 1];

export function Hero({ onAddPhoto }: { onAddPhoto: () => void }) {
  const stepsRef = useRef<HTMLDivElement>(null);
  return (
    <section className="band pine hero" id="top" aria-labelledby="hero-title">
      <div className="hero-copy">
        <h1 id="hero-title">Your pet has a twin still waiting for a home</h1>
        <p className="lead">
          Add a photo of your cat or dog. We find a rescue with similar colouring, and you can pay for
          one real thing it needs, from RM 8.
        </p>
        <div className="actions">
          <button type="button" className="btn btn-marigold" onClick={onAddPhoto}>
            <Camera size={20} aria-hidden="true" /> Add my pet&apos;s photo
          </button>
          <a className="btn btn-line" href="#twin">
            Try a sample pet
          </a>
        </div>
        <p className="fine">Your photo stays on your device. Nothing is uploaded.</p>
      </div>
      <HeroField stepsRef={stepsRef} />
      <div className="steps" ref={stepsRef}>
        <div className="step">
          <h2>
            <em>{pct(last(wait).shareOfAll)}</em> were still listed after 100 days
          </h2>
          <p>More pets ended up there than in any other group.</p>
        </div>
        <div className="step">
          <h2>
            With no photo, <em>{pct(photos[0].longShare)}</em> waited that long
          </h2>
          <p>
            With seven or more photos, {pct(last(photos).longShare)} did. Photos may not be the only
            cause, but they are the easiest thing to fix.
          </p>
        </div>
        <div className="step">
          <h2>
            The smallest rescuers wait longest: <em>{pct(rescuers[0].longShare)}</em>
          </h2>
          <p>
            That’s people listing one or two pets, against {pct(last(rescuers).longShare)} for those
            listing ten or more. They’re who PawTwin is for.
          </p>
          <a className="btn btn-marigold" href="#twin">
            Meet your pet’s twin
          </a>
        </div>
      </div>
    </section>
  );
}
