import { Camera, Heart } from 'lucide-react';
import { useRef } from 'react';
import type { ShelterPet } from '../types';
import { rm } from '../lib/money';
import { columnsFor } from '../lib/petField';
import { HeroField } from './HeroField';

const pct = (n: number) => `${Math.round(n * 100)}%`;
const wait = columnsFor('wait');
const photos = columnsFor('photos');
const rescuers = columnsFor('rescuer');
const last = <T,>(items: T[]) => items[items.length - 1];

interface HeroProps {
  onAddPhoto: () => void;
  /** The rescue in a link a friend sent. */
  shared?: ShelterPet;
  onHelp: (petId: string) => void;
}

export function Hero({ onAddPhoto, shared, onHelp }: HeroProps) {
  const stepsRef = useRef<HTMLDivElement>(null);
  return (
    <section className="band pine hero" id="top" aria-labelledby="hero-title">
      {shared ? <div className="hero-copy">
        <img className="hero-shared" src={shared.photoUrl} alt={`${shared.name}, ${shared.breed}`} width={512} height={512} />
        <h1 id="hero-title">{shared.name} is a twin. Who’s your pet’s?</h1>
        <p className="lead">
          A friend sent you {shared.name}, who has waited {shared.daysWaiting} days for a home. Help from{' '}
          {rm(Math.min(...shared.milestones.map((m) => m.amountRm)))}, or add your pet’s photo to meet their own rescue twin.
        </p>
        <div className="actions">
          <button type="button" className="btn btn-marigold" onClick={() => onHelp(shared.id)}>
            <Heart size={20} aria-hidden="true" /> Help {shared.name}
          </button>
          <button type="button" className="btn btn-line" onClick={onAddPhoto}>
            <Camera size={20} aria-hidden="true" /> Find my pet’s twin
          </button>
        </div>
        <p className="fine">{shared.name} is a made-up rescue in a demo. Your photo stays on your device.</p>
      </div> : <div className="hero-copy">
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
      </div>}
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
