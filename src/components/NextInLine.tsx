import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { SHELTER_PETS } from '../data/shelterPets';
import { nextInLine } from '../lib/nextInLine';
import { familyMessage, homePath } from '../lib/share';
import { WhatsApp } from './ShareButton';

/** Send one of the example pets home and see what their family is sent. */
export function NextInLine() {
  const [home, setHome] = useState(SHELTER_PETS[0]);
  const { pet, sameRescuer } = nextInLine(home, SHELTER_PETS)!;
  const message = familyMessage(home, pet);
  return (
    <section className="band blush" id="next" aria-labelledby="next-title">
      <div className="next">
        <div className="next-pick">
          <h2 id="next-title">One link, sent on adoption day</h2>
          <p>
            When a pet goes home, the rescuer sends the family a link. It shows them who’s next, at the
            same rescue if someone is waiting there. Pick who just got adopted.
          </p>
          <div className="thumbs" role="group" aria-label="Who just got adopted">
            {SHELTER_PETS.map((p) => (
              <button key={p.id} type="button" aria-pressed={p === home} onClick={() => setHome(p)}>
                <img src={p.photoUrl} alt="" width={40} height={40} />
                {p.name}
              </button>
            ))}
          </div>
          <p className="fine" role="status">
            {sameRescuer
              ? `Why ${pet.name}? Both pets are with ${pet.shelterName}, `
              : `Why ${pet.name}? ${home.shelterName} has nobody else waiting, `}
            {pet.daysWaiting > 100
              ? `and ${pet.name} has waited longest, ${pet.daysWaiting} days.`
              : `and our model expects ${pet.name} to wait longest.`}
          </p>
        </div>
        <div className="next-sent">
          <article className="bubble" key={home.id}>
            <div className="family-face">
              <img src={home.photoUrl} alt={home.name} />
              <span className="is-waiting"><img src={pet.photoUrl} alt={pet.name} /></span>
            </div>
            <p>{message}</p>
          </article>
          <div className="actions">
            <a className="btn btn-main" href={homePath(home.id)}>
              Open {home.name}’s family page <ArrowRight size={18} aria-hidden="true" />
            </a>
            <WhatsApp message={`${message} (Example pets, not real listings.)`} path={homePath(home.id)} label="Send it" />
          </div>
        </div>
      </div>
    </section>
  );
}

export const NEXT_WIDGET = { width: 340, height: 400 };

/** What `/?embed=next&home=<pet id>` renders where a site says an adoption went through. */
export function NextWidget({ homeId }: { homeId: string }) {
  const home = SHELTER_PETS.find((p) => p.id === homeId);
  const next = home && nextInLine(home, SHELTER_PETS);
  if (!home || !next) return <p className="widget-missing">This pet is no longer listed.</p>;
  return (
    <main className="finder">
      <div className="finder-face">
        <img src={home.photoUrl} alt={home.name} />
        <span className="is-waiting"><img src={next.pet.photoUrl} alt={next.pet.name} /></span>
      </div>
      <div className="finder-say">
        <h1>{home.name} is home. {next.pet.name} is next.</h1>
        <p>
          {next.pet.name} has waited {next.pet.daysWaiting} days at {next.pet.shelterName}.
        </p>
        <a className="btn btn-main" href={homePath(home.id)} target="_blank" rel="noopener">
          Meet {next.pet.name}
        </a>
      </div>
    </main>
  );
}
