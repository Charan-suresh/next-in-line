import { Heart } from 'lucide-react';
import type { ShelterPet } from '../types';
import { daysBetween, type Pledge, progress } from '../lib/monthly';
import { rm } from '../lib/money';
import { type Monthly, today } from '../lib/saved';

const date = new Intl.DateTimeFormat('en-MY', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
export const day = (iso: string) => date.format(new Date(`${iso}T00:00:00Z`));
const times = (n: number) => `${n} ${n === 1 ? 'gift' : 'gifts'}`;

interface MonthlyGiftProps {
  pet: ShelterPet;
  pledge: Pledge;
  monthly: Monthly;
  /** Someone else still waiting, offered once this pet is home. */
  next?: { name: string; go: () => void };
}

/** A running monthly gift, its running total, and how it ends. */
export function MonthlyGift({ pet, pledge, monthly, next }: MonthlyGiftProps) {
  const at = progress(pledge, today());
  const waited = pet.daysWaiting + Math.max(0, daysBetween(today(), at.now));
  const why = pledge.ended?.why;
  return (
    <>
      <div className="receipt" role="status">
        <h3>
          {why === 'home' ? `${pet.name} is home!` : why ? 'You’ve stopped giving' : `You’re staying with ${pet.name}`}
        </h3>
        {why === 'home' && (
          <p>Adopted after {waited} days. Your monthly gift stopped by itself, so there’s nothing more to pay.</p>
        )}
        {why === 'stopped' && <p>There’s nothing more to pay. Thank you for the time you gave {pet.name}.</p>}
        <table>
          <tbody>
            <tr>
              <th scope="row">Given, {times(at.gifts)}</th>
              <td>{rm(at.total)}</td>
            </tr>
            <tr>
              <th scope="row">Payment fees</th>
              <td>−{rm(at.total - at.reached)}</td>
            </tr>
            <tr className="rule reach">
              <th scope="row">Reached the rescuer</th>
              <td>{rm(at.reached)}</td>
            </tr>
          </tbody>
        </table>
        {at.next && (
          <p className="fine">
            Next gift: {rm(pledge.amountRm)} on {day(at.next)}, unless {pet.name} is home by then.
          </p>
        )}
        {why === 'home' && <p className="stamp">Home · demo</p>}
      </div>
      {why ? (
        <div className="actions">
          {why === 'home' && next && (
            <button type="button" className="btn btn-marigold" onClick={next.go}>
              <Heart size={18} aria-hidden="true" /> Meet {next.name}, still waiting
            </button>
          )}
          <button type="button" className="btn btn-line" onClick={() => monthly.clear(pet.id)}>
            Start the demo again
          </button>
        </div>
      ) : (
        <>
          <div className="demo-next">
            <p>
              <strong>Demo: see what happens next</strong>
            </p>
            <div className="actions">
              <button type="button" className="btn btn-line" onClick={() => monthly.skipMonth(pet.id)}>
                Skip ahead a month
              </button>
              <button type="button" className="btn btn-marigold" onClick={() => monthly.end(pet.id, 'home')}>
                {pet.name} finds a home
              </button>
            </div>
          </div>
          <button type="button" className="text-button" onClick={() => monthly.end(pet.id, 'stopped')}>
            Stop giving
          </button>
        </>
      )}
      <p className="fine">
        No money moves. In a live version, giving would end when PetFinder.my marks {pet.name} as adopted.
      </p>
    </>
  );
}

/** For returning visitors: every pet they're staying with, or saw home. */
export function Staying({ monthly, pets, onOpen }: { monthly: Monthly; pets: ShelterPet[]; onOpen: (petId: string) => void }) {
  const kept = monthly.pledges.filter((p) => p.ended?.why !== 'stopped');
  if (!kept.length) return null;
  return (
    <section className="band peach" id="staying" aria-labelledby="staying-title">
      <h2 id="staying-title">You’re with them until they’re home</h2>
      <ul className="staying">
        {kept.map((p) => {
          const pet = pets.find((x) => x.id === p.petId);
          const { next, total } = progress(p, today());
          const inside = (
            <>
              {pet && <img src={pet.photoUrl} alt="" width={64} height={64} />}
              <span>
                <strong>{p.petName}</strong>
                {next ? `RM ${total} so far. Next gift ${day(next)}.` : `Home! You gave RM ${total}.`}
              </span>
            </>
          );
          if (!pet && !p.code) return null;
          return (
            <li key={p.petId}>
              {pet ? (
                <button type="button" onClick={() => onOpen(pet.id)}>{inside}</button>
              ) : (
                <a href={`/#pet=${p.code}`}>{inside}</a>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
