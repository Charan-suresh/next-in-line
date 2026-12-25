import { useState } from 'react';
import { Bot } from 'lucide-react';
import weights from '../data/trainedWeights.json';
import next from '../data/nextResults.json';
import photo from '../data/photoModel.json';
import twin from '../data/twinResults.json';
import wait from '../data/waitResults.json';
import { evaluateBotRisk } from '../lib/botGuard';
import type { BotCheckResult } from '../types';

const { botGuard: bot } = weights;
const fmt = (n: number) => n.toLocaleString('en-US');
const pct = (n: number) => `${Math.round(n * 100)}%`;

function Scale({ marks }: { marks: { label: string; auc: number; main?: boolean }[] }) {
  return (
    <div className="scale">
      <div className="scale-track">
        {marks.map((m) => (
          <i
            key={m.label}
            className={m.main ? 'main' : ''}
            style={{ left: `${(m.auc - 0.5) * 200}%` }}
          />
        ))}
      </div>
      <div className="scale-ends">
        <span>0.5 coin flip</span>
        <span>1.0 perfect</span>
      </div>
      <ul>
        {marks.map((m) => (
          <li key={m.label}>
            <i className={m.main ? 'main' : ''} />
            {m.label} <strong>{m.auc.toFixed(3)}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Runs the game's own check on a scripted clicker: six picks, 110 ms apart, no pointer. */
function BotDemo() {
  const [result, setResult] = useState<BotCheckResult | null>(null);
  const run = () =>
    setResult(
      evaluateBotRisk(
        Array.from({ length: 6 }, (_, i) => ({
          timestampMs: i * 110,
          choice: i % 2 === 0 ? ('left' as const) : ('right' as const),
          pointerMoved: false,
        })),
      ),
    );
  return (
    <div className="bot-demo">
      <button type="button" className="btn btn-blue" onClick={run}>
        <Bot size={18} aria-hidden="true" /> Send a bot into the game
      </button>
      <p role="status">
        {result && (
          <>
            <strong>
              {result.sponsorEligible ? 'Let through' : 'Blocked'}, {Math.round(result.trustScore * 100)}% likely
              human.
            </strong>{' '}
            {result.reasons.join('. ')}.
          </>
        )}
      </p>
    </div>
  );
}

export function Evidence() {
  return (
    <section className="band sky" id="evidence" tabIndex={-1} aria-labelledby="evidence-title">
      <header className="head">
        <h1 id="evidence-title">What the models can and can’t do</h1>
        <p>
          All four run in your browser, and each was tested on data it hadn’t seen.
        </p>
      </header>
      <div className="evidence">
        <article className="evidence-wide">
          <h3>Who should be next? Better than chance, often still wrong.</h3>
          <div className="rmse">
            <p>
              <strong>{pct(next.eachRescuer['wait model'].longWait)}</strong> of the pets our model picked
              were still listed after 100 days
            </p>
            <p>
              <strong>{pct(next.eachRescuer['random pick'].longWait)}</strong> for a random pet from the
              same rescuer, and {pct(next.eachRescuer.oldest.longWait)} for the oldest pet
            </p>
          </div>
          <p>
            Tested on {fmt(next.adoptions)} past adoptions from {fmt(next.rescuers)} rescuers it hadn’t
            seen, counting each rescuer equally. A perfect pick would reach{' '}
            {pct(next.eachRescuer['best possible'].longWait)}, because many rescuers had no pet waiting that
            long. The data has no listing dates, so we treated each rescuer’s pets as if they were listed at
            the same time. {pct(next.withAnotherListing)} of adopted pets came from someone who had listed
            another pet. The model had read every pet’s photo; without that it is less accurate.
          </p>
        </article>
        <article>
          <h3>Who is your pet’s twin? Much better than chance.</h3>
          <div className="rmse">
            <p>
              <strong>{pct(twin.now.alike)}</strong> of picks share species, main colour and fur length
            </p>
            <p>
              <strong>{pct(twin.random.alike)}</strong> for a random pick, and {pct(twin.before.alike)} for
              matching by average colour
            </p>
          </div>
          <p>
            Tested on {fmt(twin.pets)} past listings, choosing from {twin.lineup} pets each time. The pick was
            the same species {(twin.now.species * 100).toFixed(1)}% of the time, but the same main colour only{' '}
            {pct(twin.now.colour)}. A pet matching on all three was there to pick {pct(twin.possible)} of the time.
          </p>
        </article>
        <article>
          <h3>Who will wait over 100 days? Useful.</h3>
          <Scale
            marks={[
              { label: 'Photo read, every question answered', auc: wait.aucPhoto, main: true },
              { label: 'Photo not read yet', auc: wait.auc },
              { label: 'Photo read, optional questions skipped', auc: wait.aucPhotoSkipped },
              { label: 'Simpler first model', auc: wait.aucBefore },
            ]}
          />
          <p>
            Trained on {fmt(wait.rows)} past listings and tested on rescuers it hadn’t seen. People
            listing a single pet wait longest: {pct(wait.onePet.real)} of their pets were still
            there after 100 days, and it expected {pct(wait.onePet.said)}. If they skip the question
            about how many they’ve listed, it says {pct(wait.onePet.saidSkipped)}, which is too hopeful.
          </p>
        </article>
        <article>
          <h3>Is this click a bot? Unproven on real traffic.</h3>
          <Scale
            marks={[
              { label: 'Logistic regression, used here', auc: bot.cvAucLogistic, main: true },
              { label: 'Isolation forest', auc: bot.cvAucIsolationForest },
            ]}
          />
          <p>
            Tested only on {fmt(bot.syntheticSessions)} sessions we simulated, so expect a lower
            score against real bots. It looks at pace, rhythm, pattern and pointer movement.
          </p>
          <BotDemo />
        </article>
        <article>
          <h3>How appealing is a photo? A&nbsp;rough guide.</h3>
          <div className="rmse">
            <p>
              <strong>{photo.rmse.toFixed(2)}</strong> our model’s typical error
            </p>
            <p>
              <strong>{photo.rmseAverage.toFixed(2)}</strong> error from always guessing the average
            </p>
          </div>
          <p>
            Tested on {fmt(photo.photos)} listing photos, a small vision model cut the error by{' '}
            {(photo.gain * 100).toFixed(1)}%. Photo labels and average colour didn’t help at all. It
            underrates the very best photos by about {photo.maeTop} points out of 100, so we show
            three broad groups, not a score. The tips use plain rules instead.
          </p>
        </article>
      </div>
    </section>
  );
}
