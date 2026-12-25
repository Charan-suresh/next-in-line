import { SHELTER_PETS } from '../data/shelterPets';
import { cutoutName } from '../lib/cutouts';
import { Cutout } from './Cutout';

const pets = [...SHELTER_PETS].sort((a, b) => a.daysWaiting - b.daysWaiting);
const START = 30;
const END = 245;
const at = (days: number) => `${((days - START) / (END - START)) * 100}%`;
/** Height of each pet in the queue, as a share of its width. */
const TALL: Record<string, number> = { milo: 22, mochi: 20, kopi: 20, tehtarik: 25, nori: 25, shadow: 18 };

/** The example rescues queueing on a real time axis; the ground changes colour at 100 days. */
export function WaitingLine({ onSponsor }: { onSponsor: (petId: string) => void }) {
  return (
    <section className="band queue-band" id="waiting" aria-labelledby="waiting-title">
      <header className="head">
        <h2 id="waiting-title">Four of these six passed 100 days</h2>
        <p>Each pet stands at the number of days it has waited. Pick one to help. All six are
          examples.</p>
      </header>
      <ol className="queue">
        <li className="queue-mark" aria-hidden="true">100 days</li>
        {pets.map((p, i) => {
          const name = cutoutName(p.photoUrl);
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
