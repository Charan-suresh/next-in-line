import { useMemo, useRef, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Heart,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { SHELTER_PETS } from '../data/shelterPets';
import { evaluateBotRisk } from '../lib/botGuard';
import type { InteractionSample } from '../types';
import { PetPortrait } from './PetPortrait';

interface DailyGameProps {
  onVerifiedMeal: () => void;
  verifiedMeals: number;
}

interface PersonalityClue {
  petId: string;
  clue: string;
  tag: string;
  funFact: string;
}

const PERSONALITY_CLUES: PersonalityClue[] = [
  {
    petId: 'my-dog-001',
    clue: 'Loves quiet walks, polite leash manners, and resting near anyone sipping morning coffee.',
    tag: 'Gentle Soul',
    funFact: 'Kopi was rescued outside a PJ kopitiam after a monsoon and loves calm company.',
  },
  {
    petId: 'my-cat-002',
    clue: 'Chases sunbeams across warm tiles and melts the moment you scratch under his chin.',
    tag: 'Sunny Napper',
    funFact: 'Milo turns any sunny spot on the floor into his personal afternoon lounge.',
  },
  {
    petId: 'my-dog-003',
    clue: 'Wise older gentleman who keeps a gentle eye on the younger pups in the shelter.',
    tag: 'Big-Hearted Senior',
    funFact: 'Shadow is 7 years old — senior rescues often wait the longest, yet bring the calmest love.',
  },
  {
    petId: 'my-cat-004',
    clue: 'First to greet every volunteer at the door, curious about every new sound and toy.',
    tag: 'Little Explorer',
    funFact: 'Mochi loves inspecting open bags and turning paper balls into soccer games.',
  },
  {
    petId: 'my-dog-005',
    clue: 'Never stops wagging her tail even while healing up, and adores squeaky toys.',
    tag: 'Joyful Spirit',
    funFact: 'Teh Tarik stayed sweet and optimistic every single day of her recovery.',
  },
  {
    petId: 'my-cat-006',
    clue: 'Prefers curling quietly right beside a warm laptop while you read or work.',
    tag: 'Cozy Companion',
    funFact: 'Nori is the ultimate work-from-home buddy who keeps stress levels low.',
  },
];

export function DailyGame({ onVerifiedMeal, verifiedMeals }: DailyGameProps) {
  const [round, setRound] = useState(0);
  const [streak, setStreak] = useState(0);
  const [samples, setSamples] = useState<InteractionSample[]>([]);
  const [blockedCount, setBlockedCount] = useState(0);
  const [lastOutcome, setLastOutcome] = useState<{
    kind: 'match' | 'retry' | 'blocked';
    text: string;
  } | null>(null);
  const pointerMovedRef = useRef(false);

  const currentRound = useMemo(() => {
    const clueObj = PERSONALITY_CLUES[round % PERSONALITY_CLUES.length];
    const targetPet =
      SHELTER_PETS.find((p) => p.id === clueObj.petId) ?? SHELTER_PETS[0];
    const otherPets = SHELTER_PETS.filter((p) => p.id !== targetPet.id);
    const distractors = [
      otherPets[round % otherPets.length],
      otherPets[(round + 2) % otherPets.length],
    ];
    // Deterministic shuffle per round so target moves across slots naturally
    const ordered = [targetPet, ...distractors];
    const shift = round % 3;
    const options = [
      ordered[shift % 3],
      ordered[(shift + 1) % 3],
      ordered[(shift + 2) % 3],
    ];
    return { clueObj, targetPet, options };
  }, [round]);

  const botCheck = useMemo(() => evaluateBotRisk(samples), [samples]);

  function handleGuess(pickedId: string, slotIndex: number) {
    const now = Date.now();
    const nextSamples: InteractionSample[] = [
      ...samples.slice(-11),
      {
        timestampMs: now,
        choice: slotIndex % 2 === 0 ? 'left' : 'right',
        pointerMoved: pointerMovedRef.current,
      },
    ];
    pointerMovedRef.current = false;
    setSamples(nextSamples);

    const check = evaluateBotRisk(nextSamples);
    if (!check.sponsorEligible) {
      setBlockedCount((c) => c + 1);
      setLastOutcome({
        kind: 'blocked',
        text: 'Sponsor payout paused: automated click pattern detected by bot guard.',
      });
      return;
    }

    if (pickedId === currentRound.targetPet.id) {
      onVerifiedMeal();
      setStreak((s) => s + 1);
      setLastOutcome({
        kind: 'match',
        text: `It's ${currentRound.targetPet.name}! ${currentRound.clueObj.funFact} +1 sponsor-matched meal unlocked.`,
      });
      setRound((r) => r + 1);
    } else {
      setStreak(0);
      const pickedPet = SHELTER_PETS.find((p) => p.id === pickedId);
      setLastOutcome({
        kind: 'retry',
        text: `Good guess! ${pickedPet?.name ?? 'That buddy'} is wonderful too, though this quirk belongs to someone else — try another rescue!`,
      });
    }
  }

  function simulateBotBurst() {
    const base = Date.now();
    const botSamples: InteractionSample[] = Array.from({ length: 6 }, (_, i) => ({
      timestampMs: base + i * 110,
      choice: i % 2 === 0 ? 'left' : 'right',
      pointerMoved: false,
    }));
    setSamples(botSamples);
    setBlockedCount((c) => c + 6);
    setLastOutcome({
      kind: 'blocked',
      text: 'Simulated 6-click bot burst intercepted — 0 sponsor RM leaked.',
    });
  }

  return (
    <section
      className="card game-panel"
      aria-label="Daily Match the Personality Game"
      onPointerMove={() => {
        pointerMovedRef.current = true;
      }}
    >
      <div className="card-header">
        <div>
          <h2>3. Daily &ldquo;Match the Personality&rdquo;</h2>
          <p className="muted">
            Every rescue deserves love for who they are — never judged on looks.
            Match the quirk to the right buddy to unlock a mock sponsor meal.
          </p>
        </div>
        <span
          className={`pill ${
            botCheck.verdict === 'flagged_bot'
              ? 'pill-danger'
              : botCheck.verdict === 'review'
                ? 'pill-amber'
                : 'pill-sage'
          }`}
        >
          {botCheck.verdict === 'flagged_bot' ? (
            <ShieldAlert size={14} />
          ) : (
            <ShieldCheck size={14} />
          )}
          Trust {Math.round(botCheck.trustScore * 100)}%
        </span>
      </div>

      <div key={round} className="clue-card deal-in">
        <span className="pill pill-sage">
          <Sparkles size={13} /> {currentRound.clueObj.tag}
        </span>
        <p className="clue-text">&ldquo;{currentRound.clueObj.clue}&rdquo;</p>
        <span className="muted small">
          Which waiting rescue matches this personality?
        </span>
      </div>

      <div className="personality-grid">
        {currentRound.options.map((pet, idx) => (
          <button
            key={`${pet.id}-${round}`}
            type="button"
            className="arena-card personality-option deal-in"
            style={{ ['--deal-delay' as string]: `${idx * 70}ms` }}
            onClick={() => handleGuess(pet.id, idx)}
          >
            <PetPortrait
              species={pet.species}
              coatColor={pet.avatarCoat}
              accentColor={pet.avatarAccent}
              name={pet.name}
              photoUrl={pet.photoUrl}
              size={76}
            />
            <div>
              <strong>{pet.name}</strong>
              <p className="muted small">
                {pet.breed} · {pet.state}
              </p>
              <span className="arena-hint">
                <Heart size={12} /> {pet.ageMonths} mo ·{' '}
                {pet.gender === 'female' ? 'Girl' : 'Boy'}
              </span>
            </div>
          </button>
        ))}
      </div>

      {lastOutcome && (
        <div
          className={`game-feedback game-feedback-${lastOutcome.kind}`}
          role="status"
        >
          {lastOutcome.kind === 'match' ? (
            <CheckCircle2 size={16} />
          ) : lastOutcome.kind === 'blocked' ? (
            <ShieldAlert size={16} />
          ) : (
            <Heart size={16} />
          )}
          <span>{lastOutcome.text}</span>
        </div>
      )}

      <div className="game-telemetry">
        <div className="telemetry-stats">
          <span>
            <Utensils size={15} /> <strong>{verifiedMeals}</strong> verified{' '}
            {verifiedMeals === 1 ? 'meal' : 'meals'} unlocked
          </span>
          <span>
            <Sparkles size={15} /> <strong>{streak}</strong> streak
          </span>
          <span>
            <ShieldAlert size={15} /> <strong>{blockedCount}</strong> bot clicks
            blocked
          </span>
          <span className="muted small">
            Pace: {botCheck.signals.medianIntervalMs || '—'}ms · CV:{' '}
            {botCheck.signals.intervalCv} · Pointer:{' '}
            {Math.round(botCheck.signals.pointerMoveRate * 100)}%
          </span>
        </div>

        <button
          type="button"
          className="btn-secondary"
          onClick={simulateBotBurst}
        >
          <Bot size={15} /> Test Bot Attack
        </button>
      </div>
    </section>
  );
}
