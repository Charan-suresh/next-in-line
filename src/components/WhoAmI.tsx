import { useMemo, useRef, useState } from 'react';
import { Bot, RotateCcw } from 'lucide-react';
import { SHELTER_PETS } from '../data/shelterPets';
import { evaluateBotRisk } from '../lib/botGuard';
import type { InteractionSample } from '../types';

const CLUES = [
  {
    petId: 'my-dog-001',
    clue: 'I like quiet walks, good leash manners, and lying near anyone with a morning coffee.',
    fact: 'Kopi was found outside a PJ kopitiam after a monsoon.',
  },
  {
    petId: 'my-cat-002',
    clue: 'I follow sunbeams across warm tiles. Scratch under my chin and I melt.',
    fact: 'Milo naps on any floor the afternoon sun reaches.',
  },
  {
    petId: 'my-dog-003',
    clue: 'I am the old gentleman here. I keep an eye on the younger pups.',
    fact: 'Shadow is seven, and has waited longer than anyone else here.',
  },
  {
    petId: 'my-cat-004',
    clue: 'I am first to the door when a volunteer arrives. Every new sound is my business.',
    fact: 'Mochi greets volunteers at the door every morning.',
  },
  {
    petId: 'my-dog-005',
    clue: 'My leg is still healing. My tail has not noticed. Do you have a squeaky toy?',
    fact: 'Teh Tarik kept wagging right through her recovery.',
  },
  {
    petId: 'my-cat-006',
    clue: 'Work from home? I will be the warm weight right beside your laptop.',
    fact: 'Nori is calm, five, and waiting on dental care.',
  },
];

const NEEDED = 3; // picks before the bot check can judge a session

interface WhoAmIProps {
  meals: number;
  onMeals: (n: number) => void;
}

export function WhoAmI({ meals, onMeals }: WhoAmIProps) {
  const [round, setRound] = useState(0);
  const [samples, setSamples] = useState<InteractionSample[]>([]);
  const [held, setHeld] = useState(0);
  const [message, setMessage] = useState<{ tone: 'yes' | 'no' | 'stop'; text: string } | null>(null);
  const naturalInput = useRef(false);

  const { clue, target, options } = useMemo(() => {
    const c = CLUES[round % CLUES.length];
    const t = SHELTER_PETS.find((p) => p.id === c.petId)!;
    const rest = SHELTER_PETS.filter((p) => p !== t);
    const three = [t, rest[round % rest.length], rest[(round + 2) % rest.length]];
    const shift = (round * 2 + 1) % 3;
    return { clue: c, target: t, options: three.map((_, i) => three[(i + shift) % 3]) };
  }, [round]);

  const check = useMemo(() => evaluateBotRisk(samples), [samples]);
  const judged = samples.length >= NEEDED;
  const blocked = judged && !check.sponsorEligible;

  function guess(petId: string, slot: number) {
    const next: InteractionSample[] = [
      ...samples.slice(-11),
      {
        timestampMs: Date.now(),
        choice: slot % 2 === 0 ? 'left' : 'right',
        pointerMoved: naturalInput.current,
      },
    ];
    naturalInput.current = false;
    setSamples(next);

    if (next.length >= NEEDED && !evaluateBotRisk(next).sponsorEligible) {
      setHeld(0);
      setMessage({ tone: 'stop', text: 'That looks automated, so no meal was counted.' });
      return;
    }
    if (petId !== target.id) {
      const name = SHELTER_PETS.find((p) => p.id === petId)?.name;
      setMessage({ tone: 'no', text: `Not ${name}. Read it again and have another go.` });
      if (next.length >= NEEDED && held > 0) {
        onMeals(held);
        setHeld(0);
      }
      return;
    }
    setRound((r) => r + 1);
    if (next.length >= NEEDED) {
      onMeals(held + 1);
      setHeld(0);
      setMessage({ tone: 'yes', text: `It’s ${target.name}. ${clue.fact} One meal added.` });
    } else {
      setHeld((h) => h + 1);
      setMessage({
        tone: 'yes',
        text: `It’s ${target.name}. ${clue.fact} We’ll add the meal once we know you’re human.`,
      });
    }
  }

  function runBot() {
    const base = Date.now();
    setHeld(0);
    setSamples(
      Array.from({ length: 6 }, (_, i) => ({
        timestampMs: base + i * 110,
        choice: i % 2 === 0 ? 'left' : 'right',
        pointerMoved: false,
      })),
    );
    setMessage({ tone: 'stop', text: 'Six clicks, 110 ms apart. Blocked, and no meals counted.' });
  }

  function reset() {
    setSamples([]);
    setMessage(null);
  }

  return (
    <section
      className="band yellow"
      id="play"
      aria-labelledby="play-title"
      onPointerMove={(e) => {
        if (e.isTrusted) naturalInput.current = true;
      }}
      onPointerDown={(e) => {
        // Fingers tap without moving first; keyboard players never move a pointer.
        if (e.isTrusted && e.pointerType !== 'mouse') naturalInput.current = true;
      }}
      onKeyDown={(e) => {
        if (e.isTrusted && !e.repeat) naturalInput.current = true;
      }}
    >
      <div className="play">
        <header>
          <h2 id="play-title">No pet? Guess who’s talking</h2>
          <p>Each right answer counts one meal toward a sponsor’s total. Free to play.</p>
        </header>
        <blockquote key={round}>{clue.clue}</blockquote>
        <div className="play-options">
          {options.map((p, i) => (
            <button key={p.id} type="button" onClick={() => guess(p.id, i)}>
              <img src={p.photoUrl} alt="" width={512} height={512} />
              <strong>{p.name}</strong>
            </button>
          ))}
        </div>
        <p className={`play-message ${message?.tone ?? ''}`} role="status">
          {message?.text ?? ' '}
        </p>
        <div className="play-foot">
          <p className="meals">
            <strong>{meals}</strong> {meals === 1 ? 'meal' : 'meals'} counted
            {held > 0 && <span>, {held} on hold</span>}
          </p>
          <div className="guard">
            <p>
              <strong>
                {!judged
                  ? `Bot check starts after ${NEEDED} answers`
                  : blocked
                    ? 'Bot check: blocked'
                    : `Bot check: ${Math.round(check.trustScore * 100)}% likely human`}
              </strong>
              {judged && <span>{check.reasons.join('. ')}.</span>}
            </p>
            {blocked ? (
              <button type="button" className="btn btn-ink" onClick={reset}>
                <RotateCcw size={18} aria-hidden="true" /> Play as a human
              </button>
            ) : (
              <button type="button" className="btn btn-ink" onClick={runBot}>
                <Bot size={18} aria-hidden="true" /> Send in a bot
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
