import { useMemo, useRef, useState } from 'react';
import { Bot, ShieldAlert, ShieldCheck, Sparkles, Utensils } from 'lucide-react';
import { SHELTER_PETS } from '../data/shelterPets';
import { evaluateBotRisk } from '../lib/botGuard';
import { analyzePhoto } from '../lib/scoring';
import type { InteractionSample } from '../types';
import { PetPortrait } from './PetPortrait';

interface DailyGameProps {
  onVerifiedMeal: () => void;
  verifiedMeals: number;
}

export function DailyGame({ onVerifiedMeal, verifiedMeals }: DailyGameProps) {
  const [round, setRound] = useState(0);
  const [samples, setSamples] = useState<InteractionSample[]>([]);
  const [blockedCount, setBlockedCount] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string>(
    'Pick which rescue profile photo grabs your attention first. Each verified round unlocks 1 sponsor-matched meal (simulated).',
  );
  const pointerMovedRef = useRef(false);

  const pair = useMemo(() => {
    const leftIdx = round % SHELTER_PETS.length;
    const rightIdx = (round * 2 + 1) % SHELTER_PETS.length;
    const left = SHELTER_PETS[leftIdx];
    const right =
      SHELTER_PETS[rightIdx === leftIdx ? (rightIdx + 1) % SHELTER_PETS.length : rightIdx];
    return {
      left,
      right,
      leftScore: analyzePhoto(left.features).pawpularityScore,
      rightScore: analyzePhoto(right.features).pawpularityScore,
    };
  }, [round]);

  const botCheck = useMemo(() => evaluateBotRisk(samples), [samples]);

  function handlePick(choice: 'left' | 'right') {
    const now = Date.now();
    const nextSamples: InteractionSample[] = [
      ...samples.slice(-11),
      {
        timestampMs: now,
        choice,
        pointerMoved: pointerMovedRef.current,
      },
    ];
    pointerMovedRef.current = false;
    setSamples(nextSamples);

    const check = evaluateBotRisk(nextSamples);
    if (check.sponsorEligible) {
      onVerifiedMeal();
      const picked = choice === 'left' ? pair.left : pair.right;
      setStatusMessage(
        `Verified human pick (${picked.name})! +1 meal unlocked by KibbleCare MY (mock sponsor).`,
      );
    } else {
      setBlockedCount((c) => c + 1);
      setStatusMessage(
        'Sponsor payout paused: automated click pattern detected by bot guard.',
      );
    }
    setRound((r) => r + 1);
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
    setStatusMessage(
      'Simulated 6-click bot burst intercepted — 0 sponsor RM leaked.',
    );
  }

  return (
    <section
      className="card game-panel"
      aria-label="Daily Paw-or-Pass Community Game"
      onPointerMove={() => {
        pointerMovedRef.current = true;
      }}
    >
      <div className="card-header">
        <div>
          <h2>3. Daily &ldquo;Paw-or-Pass&rdquo; (Sponsor-Backed Loop)</h2>
          <p className="muted">
            Zero-cash giving: verified human engagement unlocks mock sponsor
            meals while our ML bot guard stops click farms.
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

      <div className="game-arena">
        {(['left', 'right'] as const).map((side) => {
          const pet = side === 'left' ? pair.left : pair.right;
          const score = side === 'left' ? pair.leftScore : pair.rightScore;
          return (
            <button
              key={`${side}-${pet.id}-${round}`}
              type="button"
              className="arena-card deal-in"
              style={{ ['--deal-delay' as string]: side === 'left' ? '0ms' : '90ms' }}
              onClick={() => handlePick(side)}
            >
              <PetPortrait
                species={pet.species}
                coatColor={pet.avatarCoat}
                accentColor={pet.avatarAccent}
                name={pet.name}
                photoUrl={pet.photoUrl}
                size={88}
              />
              <div>
                <strong>{pet.name}</strong>
                <p className="muted small">
                  {pet.breed} · {pet.daysWaiting}d waiting
                </p>
                <span className="arena-hint">
                  <Sparkles size={13} /> Model est. {score}/100
                </span>
              </div>
            </button>
          );
        })}
      </div>

      <div className="game-telemetry">
        <div className="telemetry-stats">
          <span>
            <Utensils size={15} /> <strong>{verifiedMeals}</strong> verified{' '}
            {verifiedMeals === 1 ? 'meal' : 'meals'} unlocked
          </span>
          <span>
            <ShieldAlert size={15} /> <strong>{blockedCount}</strong> bot clicks
            blocked
          </span>
          <span className="muted small">
            Median pace: {botCheck.signals.medianIntervalMs || '—'}ms · CV:{' '}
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

      <p className="muted small" style={{ marginTop: 10 }}>
        {statusMessage} ({botCheck.reasons[0]})
      </p>
    </section>
  );
}
