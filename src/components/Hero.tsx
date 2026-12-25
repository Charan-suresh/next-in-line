import { Camera, Heart } from 'lucide-react';
import { useMemo, useRef } from 'react';
import type { ShelterPet } from '../types';
import { cutoutName } from '../lib/cutouts';
import { rm } from '../lib/money';
import { columnsFor } from '../lib/petField';
import { HeroField } from './HeroField';

const pct = (n: number) => `${Math.round(n * 100)}%`;
const wait = columnsFor('wait');
const photos = columnsFor('photos');
const rescuers = columnsFor('rescuer');
const last = <T,>(items: T[]) => items[items.length - 1];
const PAIRS = [['kopi', 'tehtarik'], ['milo', 'mochi']] as const;

interface HeroProps {
  onAddPhoto: () => void;
  /** The rescue in a link a friend sent. */
  shared?: ShelterPet;
  onHelp: (petId: string) => void;
}

export function Hero({ onAddPhoto, shared, onHelp }: HeroProps) {
  const stepsRef = useRef<HTMLDivElement>(null);
  const pairs = useMemo(() => {
    const name = cutoutName(shared?.photoUrl);
    return name ? ([[name, name]] as const) : PAIRS;
  }, [shared]);
  return (
    <section className="hero" id="top" aria-labelledby="hero-title">
      {shared ? (
        <h1 id="hero-title">
          <span>Find your pet’s twin. </span>
          <span>Maybe {shared.name}, day {shared.daysWaiting}.</span>
        </h1>
      ) : (
        <h1 id="hero-title">
          <span>Your pet has a home. </span>
          <span>Their twin is still waiting.</span>
        </h1>
      )}
      <HeroField stepsRef={stepsRef} pairs={pairs} />
      <div className="hero-mine">
        <p>
          {shared
            ? 'Add a photo of your cat or dog to meet the rescue that looks most like them.'
            : 'Add a photo of your cat or dog. We’ll find a rescue that looks like them.'}
        </p>
        <button type="button" className="btn btn-main" onClick={onAddPhoto}>
          <Camera size={20} aria-hidden="true" /> Add my pet’s photo
        </button>
        <p className="fine">The photo stays on your device.</p>
      </div>
      <div className="hero-twin">
        {shared ? (
          <>
            <p>
              A friend sent you {shared.name}, who is waiting for a home in {shared.state}. Help from{' '}
              {rm(Math.min(...shared.milestones.map((m) => m.amountRm)))}.
            </p>
            <button type="button" className="btn btn-ink" onClick={() => onHelp(shared.id)}>
              <Heart size={20} aria-hidden="true" /> Help {shared.name}
            </button>
            <p className="fine">{shared.name} is an example pet.</p>
          </>
        ) : (
          <>
            <p>Then pay for one real thing that rescue needs, from RM 8.</p>
            <a className="btn btn-ink" href="#twin">Try a sample pet</a>
          </>
        )}
      </div>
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
            With seven or more photos, {pct(last(photos).longShare)} did. That doesn’t
            prove photos are the cause: between pets from the same rescuer, extra photos made no
            clear difference.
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
          <a className="btn btn-main" href="#twin">
            Meet your pet’s twin
          </a>
        </div>
      </div>
    </section>
  );
}
