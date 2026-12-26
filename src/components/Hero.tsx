import { ArrowRight, Camera, Heart } from 'lucide-react';
import { useMemo, useRef } from 'react';
import type { ShelterPet } from '../types';
import { cutoutName } from '../lib/cutouts';
import { rm } from '../lib/money';
import { homePath } from '../lib/share';
import { columnsFor } from '../lib/petField';
import { HeroField } from './HeroField';

const pct = (n: number) => `${Math.round(n * 100)}%`;
const wait = columnsFor('wait');
const photos = columnsFor('photos');
const rescuers = columnsFor('rescuer');
const last = <T,>(items: T[]) => items[items.length - 1];
const PAIRS = [['kopi', 'shadow'], ['milo', 'nori']] as const;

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
          <span>One pet goes home. </span>
          <span>Another is next in line.</span>
        </h1>
      )}
      <HeroField stepsRef={stepsRef} pairs={pairs} />
      <div className="hero-mine">
        {shared ? (
          <>
            <p>Add a photo of your cat or dog to meet the rescue that looks most like them.</p>
            <button type="button" className="btn btn-main" onClick={onAddPhoto}>
              <Camera size={20} aria-hidden="true" /> Add my pet’s photo
            </button>
            <p className="fine">The photo stays on your device.</p>
          </>
        ) : (
          <>
            <p>
              On adoption day, the new family claims a free brand starter voucher — releasing a
              RM 70–90 Welcome Bounty to the rescuer — and meets who is next in line.
            </p>
            <a className="btn btn-main" href={homePath('my-dog-001')}>
              See what a family sees <ArrowRight size={20} aria-hidden="true" />
            </a>
          </>
        )}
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
            <p>
              Our Wait Model steers brand budgets to the pets most likely to wait past 100 days —
              especially at 1–2 pet rescuers.
            </p>
            <a className="btn btn-ink" href="#bounties">See Welcome Bounties</a>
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
            listing ten or more. They’re who our Welcome Bounties are built to fund.
          </p>
          <a className="btn btn-main" href="#bounties">
            See how bounties reach them
          </a>
        </div>
      </div>
    </section>
  );
}
