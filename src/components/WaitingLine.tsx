import { SHELTER_PETS } from '../data/shelterPets';

const pets = [...SHELTER_PETS].sort((a, b) => a.daysWaiting - b.daysWaiting);
const START = 30;
const END = 245;
const at = (days: number) => `${((days - START) / (END - START)) * 100}%`;

/** The demo rescues standing on a real time axis, with the 100-day mark drawn in. */
export function WaitingLine({ onSponsor }: { onSponsor: (petId: string) => void }) {
  return (
    <section className="band pandan" id="waiting" aria-labelledby="waiting-title">
      <header className="head">
        <h2 id="waiting-title">Four of these six passed 100 days</h2>
        <p>Each pet stands at the number of days it has waited. Pick one to help. These six are
          invented examples.</p>
      </header>
      <ol className="line">
        <li className="line-mark" style={{ ['--at' as string]: at(100) }} aria-hidden="true">
          <span>100 days</span>
        </li>
        {pets.map((p, i) => (
          <li
            key={p.id}
            className={`line-pet ${i % 2 ? 'below' : 'above'} ${p.daysWaiting > 100 ? 'late' : ''}`}
            style={{ ['--at' as string]: at(p.daysWaiting), ['--i' as string]: i }}
          >
            <button type="button" onClick={() => onSponsor(p.id)}>
              <img src={p.photoUrl} alt="" loading="lazy" width={512} height={512} />
              <span className="line-text">
                <strong>{p.name}</strong>
                <span>{p.daysWaiting} days</span>
                <em>Help {p.name}</em>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
