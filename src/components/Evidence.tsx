import { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import bounty from '../data/bountyResults.json';
import insights from '../data/listingInsights.json';
import weights from '../data/trainedWeights.json';
import next from '../data/nextResults.json';
import photo from '../data/photoModel.json';
import wait from '../data/waitResults.json';
import { evaluateBountyClaim, type BountyClaimVerdict } from '../lib/bounty';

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

/** Runs the bounty fraud guard against a fake-listing farm: 1-day listing, 4 claims in 7 days, 1s click. */
function FraudDemo() {
  const [result, setResult] = useState<BountyClaimVerdict | null>(null);
  const run = () =>
    setResult(
      evaluateBountyClaim({
        bountyRm: 90,
        adopterVoucherScanned: true,
        alreadyClaimed: false,
        listingAgeDays: 1,
        rescuerClaimsLast7Days: 4,
        claimSeconds: 1,
        pointerMoved: false,
      }),
    );
  return (
    <div className="bot-demo">
      <button type="button" className="btn btn-blue" onClick={run}>
        <ShieldAlert size={18} aria-hidden="true" /> Test fake-adoption farm claim
      </button>
      <p role="status">
        {result && (
          <>
            <strong>{result.summary}</strong>{' '}
            Failed checks:{' '}
            {result.checks
              .filter((c) => !c.passed)
              .map((c) => c.label)
              .join(', ')}
            .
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
          Every model runs in your browser with zero AI server cost, and each backtest was run on
          rescuers the model had never seen during training.
        </p>
      </header>
      <div className="evidence">
        <article className="evidence-wide">
          <h3>Where should brand bounties go? Nearly twice as many long-waiting pets — without gaming.</h3>
          <div className="rmse">
            <p>
              <strong>{pct(bounty.policies.waitModel.longWaitShare)}</strong> of top-20% listings
              picked by our non-gameable Wait Model waited past 100 days (
              {bounty.policies.waitModel.liftVsRandom.toFixed(2)}× random)
            </p>
            <p>
              <strong>{pct(bounty.policies.waitModel.smallRescuerShare)}</strong> of those bounties
              went to 1–2 pet individual rescuers, vs {pct(bounty.policies.random.smallRescuerShare)}{' '}
              for random ({pct(bounty.policies.random.longWaitShare)} long-wait) and{' '}
              {pct(bounty.policies.oldest.longWaitShare)} for oldest-first
            </p>
          </div>
          <p>
            Tested with 5-fold GroupKFold across {fmt(bounty.rows)} PetFinder.my listings (2017–2019)
            from {fmt(bounty.rescuers)} unseen rescuers using <strong>non-gameable tabular traits
            only</strong> (AUC {bounty.unseenRescuerAuc.toFixed(3)}, cutoff {bounty.threshold.toFixed(3)};
            excludes PhotoAmt, Description and Fee so degrading a listing never raises eligibility).
            Rescuer-clustered bootstrap 95% gain over random: +
            {Math.round(bounty.gain95[0] * 100)} to +{Math.round(bounty.gain95[1] * 100)} percentage
            points. Implied adoption coverage under this rule is{' '}
            {pct(bounty.coverageBounds.floor)}–{pct(bounty.coverageBounds.ceiling)}. Real-world
            adoption lift (uplift) is not yet measured and requires a live pilot.
          </p>
        </article>
        <article className="evidence-wide">
          <h3>Observational bottlenecks in 2017–2019 PetFinder.my listings</h3>
          <div className="insight-grid">
            <div>
              <strong>
                {pct(insights.feeTrap.localDogsFree.longWaitShare)} vs{' '}
                {pct(insights.feeTrap.localDogsFee51To150.longWaitShare)}
              </strong>
              <p>
                Local mixed dogs (3m+) waiting &gt;100d at RM 0 ({fmt(insights.feeTrap.localDogsFree.n)}{' '}
                pets, {fmt(insights.feeTrap.localDogsFree.rescuers)} rescuers) vs RM 51–150 (
                {fmt(insights.feeTrap.localDogsFee51To150.n)} pets,{' '}
                {fmt(insights.feeTrap.localDogsFee51To150.rescuers)} rescuers).{' '}
                {pct(insights.soloRescuers.vettedShareOfLongWait)} of long-stay pets were already
                vetted, yet {pct(insights.soloRescuers.zeroFeeShareOverall)} listed at RM 0.
              </p>
            </div>
            <div>
              <strong>
                {pct(insights.byState[0].longWaitShare)} vs {pct(insights.byState[5].longWaitShare)}
              </strong>
              <p>
                Long-stay share in Selangor ({fmt(insights.byState[0].listings)} pets,{' '}
                {fmt(insights.byState[0].rescuers)} rescuers) vs Melaka (
                {fmt(insights.byState[5].listings)} pets, {fmt(insights.byState[5].rescuers)}{' '}
                rescuers), Negeri Sembilan ({pct(insights.byState[4].longWaitShare)}) and Penang (
                {pct(insights.byState[3].longWaitShare)}).
              </p>
            </div>
            <div>
              <strong>
                {pct(insights.visibilityTraps.chineseText.longWaitShare)} &amp;{' '}
                {pct(insights.visibilityTraps.genericOrMissingName.longWaitShare)}
              </strong>
              <p>
                Long-stay share associated with Chinese-text descriptions (
                {fmt(insights.visibilityTraps.chineseText.n)} pets,{' '}
                {fmt(insights.visibilityTraps.chineseText.rescuers)} rescuers) and unnamed/generic
                listings ({fmt(insights.visibilityTraps.genericOrMissingName.n)} pets,{' '}
                {fmt(insights.visibilityTraps.genericOrMissingName.rescuers)} rescuers).
              </p>
            </div>
          </div>
          <p>
            Measured across {fmt(insights.rows)} listings from {fmt(insights.rescuers)} rescuers (
            {pct(insights.soloRescuers.onePetRescuerShare)} listed only 1 pet). These are
            observational associations from 2017–2019 data — rescuer type can confound fee and
            regional differences — so rescuer alerts present them as context, not causal claims.
          </p>
        </article>
        <article className="evidence-wide">
          <h3>Who should be next in line? Better than chance, often still wrong.</h3>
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
          <h3>Fraud &amp; bot resistance: prototype rules, unproven live.</h3>
          <p>
            <strong>Simulated cadence check only (not real-world evidence):</strong> a logistic
            classifier trained on {fmt(bot.syntheticSessions)} synthetic sessions scored{' '}
            {bot.cvAucLogistic.toFixed(3)} AUC against our own synthetic scripts — circular by
            design and expected to drop sharply on live traffic.
          </p>
          <p>
            For bounties, browser rules check listing age (≥3 days), duplicate locks, weekly pace,
            and live interaction timing. Known gaps: client-side checks can be bypassed and cannot
            stop friend-collusion. Production requires server-side enforcement, clinic/retail
            voucher redemption with adopter phone/IC checks, care-credit (non-cash) payouts, and an
            annual cap per unverified solo rescuer.
          </p>
          <FraudDemo />
        </article>
        <article className="evidence-wide">
          <h3>How appealing is a photo? A rough guide — better for spotting spoiled shots.</h3>
          <div className="rmse">
            <p>
              <strong>{photo.rmse.toFixed(2)}</strong> our browser DINOv2 model’s typical error on
              9,912 listing photos
            </p>
            <p>
              <strong>{photo.rmseAverage.toFixed(2)}</strong> error from always guessing the average
              (a {(photo.gain * 100).toFixed(1)}% cut in RMSE)
            </p>
          </div>
          <p>
            Tested on {fmt(photo.photos)} listing photos, a quantized small vision model (23 MB ONNX)
            runs privately in the browser and catches spoiled lead shots (blur, clutter, dark frames)
            at the top of a rescuer’s roll. Because it underrates the very best photos by about{' '}
            {photo.maeTop} points out of 100, we show three broad groups rather than a fake precision
            score.
          </p>
        </article>
      </div>
    </section>
  );
}
