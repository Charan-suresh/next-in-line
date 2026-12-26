import { SHELTER_PETS } from '../data/shelterPets';
import { bountyForPet } from '../lib/bounty';
import { cutoutName } from '../lib/cutouts';
import { rm } from '../lib/money';
import { Cutout } from './Cutout';

const pets = [...SHELTER_PETS].sort((a, b) => a.daysWaiting - b.daysWaiting);
const START = 48;
const END = 232;
const at = (days: number) => `${((days - START) / (END - START)) * 100}%`;
/** Height of each pet, as a share of the queue’s width: as big as fits without touching a neighbour. */
const TALL: Record<string, number> = { milo: 19, mochi: 17, kopi: 14.5, tehtarik: 18.5, nori: 18.5, shadow: 11.5 };

/** The example rescues queueing on a real time axis; the ground changes colour at 100 days. */
export function WaitingLine({ onSponsor }: { onSponsor: (petId: string) => void }) {
  return (
    <section className="band queue-band" id="waiting" aria-labelledby="waiting-title">
      <header className="head">
        <h2 id="waiting-title">Four of these six passed 100 days</h2>
        <p>
          Each pet stands at the number of days it has waited. Pets past 100 days — or flagged by
          our Wait Model — carry a brand Welcome Bounty. Pick one to help. All six are examples.
        </p>
      </header>
      <ol className="queue">
        <li className="queue-mark" aria-hidden="true">100 days</li>
        {pets.map((p, i) => {
          const name = cutoutName(p.photoUrl);
          const bounty = bountyForPet(p);
          return (
            <li
              key={p.id}
              className={`queue-pet is-${name} ${p.daysWaiting > 100 ? 'late' : ''}`}
              style={{ ['--at' as string]: at(p.daysWaiting), ['--i' as string]: i, ['--tall' as string]: TALL[name] }}
            >
              <button type="button" onClick={() => onSponsor(p.id)}>
                <Cutout photoUrl={p.photoUrl} />
                <span className="queue-text">
                  <strong>{p.name}</strong>
                  <span>{p.daysWaiting} days</span>
                  {bounty.eligible && <small className="queue-bounty">{rm(bounty.bountyRm)} bounty</small>}
                  <em>Help {p.name}</em>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
