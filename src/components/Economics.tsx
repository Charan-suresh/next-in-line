import { useState } from 'react';
import { DOWNLOAD_MB } from './PhotoAppeal';
import { BOUNTY_BACKTEST, bountyEconomics } from '../lib/bounty';
import { type Guess, INCOME, income, MYR_PER_USD, type PaymentRail } from '../lib/money';

const TRAFFIC_USD_PER_GB = 0.12;
// Worst case: all 1,000 people download the photo model, on a host that charges for traffic.
const HOSTING_USD = 0.2 + DOWNLOAD_MB * TRAFFIC_USD_PER_GB;
const HOSTING_RM = HOSTING_USD * MYR_PER_USD;
const whole = (n: number) => `RM ${Math.round(n).toLocaleString('en-US')}`;

const tens = (n: number) => `RM ${(Math.round(n / 10) * 10).toLocaleString('en-US')}`;
const ROWS = [
  ['Low', INCOME.low],
  ['Middle', INCOME.middle],
  ['High', INCOME.high],
] as const;
/** PetFinder.my averages ~412 adoptions/month (~89,000 over 18 years). */
const PLATFORM_ADOPTIONS_MONTH = 412;
/** 10% of 412 monthly adopters giving RM 20 ≈ 41 gifts/month. */
const FAMILIES_MONTH: Guess = { givers: 41, giftRm: 20 };

const FLOOR_PCT = Math.round(BOUNTY_BACKTEST.coverageBounds.floor * 100);
const MID_PCT = Math.round(BOUNTY_BACKTEST.coverageBounds.midpoint * 100);
const CEIL_PCT = Math.round(BOUNTY_BACKTEST.coverageBounds.ceiling * 100);

export function Economics() {
  const [coverage, setCoverage] = useState(MID_PCT);
  const [claimRate, setClaimRate] = useState(45);
  const [bountyRm, setBountyRm] = useState(80);
  const [givers, setGivers] = useState<number>(INCOME.middle.givers);
  const [gift, setGift] = useState<number>(INCOME.middle.giftRm);
  const [rail, setRail] = useState<PaymentRail>('stripe_my');

  const of = (guess: Guess) => income(guess, rail, HOSTING_RM);
  const longest = of(INCOME.high).total;
  const familiesMonth = income(FAMILIES_MONTH, rail, 0);
  const brandPool = bountyEconomics({
    monthlyAdoptions: PLATFORM_ADOPTIONS_MONTH,
    bountyCoveragePct: coverage,
    voucherClaimRatePct: claimRate,
    avgBountyRm: bountyRm,
  });
  const lowBrand = bountyEconomics({
    monthlyAdoptions: PLATFORM_ADOPTIONS_MONTH,
    bountyCoveragePct: FLOOR_PCT,
    voucherClaimRatePct: 35,
    avgBountyRm: 70,
  });
  const highBrand = bountyEconomics({
    monthlyAdoptions: PLATFORM_ADOPTIONS_MONTH,
    bountyCoveragePct: CEIL_PCT,
    voucherClaimRatePct: 60,
    avgBountyRm: 90,
  });
  const mine = of({ givers, giftRm: gift });

  return (
    <section className="band paper" id="costs" aria-labelledby="costs-title">
      <div className="costs">
        <header className="head">
          <h2 id="costs-title">
            About {whole(HOSTING_RM)} per 1,000 users to run — vs {tens(of(INCOME.middle).reach)} in
            visitor gifts + {tens(brandPool.reachRm)}/mo in brand credits
          </h2>
          <p>
            <strong>Per 1,000 active visitors:</strong> worst-case static hosting + ONNX bandwidth is{' '}
            <strong>RM {HOSTING_RM.toFixed(2)}</strong> (RM 0 on Cloudflare Pages), against{' '}
            <strong>{whole(of(INCOME.low).reach)}–{whole(of(INCOME.high).reach)}</strong> in direct
            Care Pack gifts (middle {whole(of(INCOME.middle).reach)}). Platform-wide across
            PetFinder.my’s ~{PLATFORM_ADOPTIONS_MONTH} monthly adoptions, brand care-credit bounties
            could add {tens(lowBrand.reachRm)}–{tens(highBrand.reachRm)}/month.
          </p>
        </header>

        <div className="bounty-econ">
          <div className="bounty-econ-head">
            <h3>1. Brand-funded care-credit bounties (platform-wide, per month)</h3>
            <p aria-live="polite">
              <strong>{whole(brandPool.reachRm)}</strong> in vet/food care credits across{' '}
              <strong>{brandPool.fundedAdoptions}</strong> verified adoptions (RM 0 merchant MDR on
              bank/credit settlement)
            </p>
          </div>
          <div className="cost-inputs">
            <label className="range" htmlFor="bounty-coverage">
              <span>
                Adoptions carrying a bounty ({FLOOR_PCT}–{CEIL_PCT}% backtest bounds){' '}
                <strong>{coverage}%</strong>
              </span>
              <input
                id="bounty-coverage"
                type="range"
                min={FLOOR_PCT}
                max={CEIL_PCT}
                step={1}
                value={coverage}
                onChange={(e) => setCoverage(Number(e.target.value))}
              />
            </label>
            <label className="range" htmlFor="bounty-claim">
              <span>
                Adopters who redeem the free voucher (estimate) <strong>{claimRate}%</strong>
              </span>
              <input
                id="bounty-claim"
                type="range"
                min={20}
                max={75}
                step={5}
                value={claimRate}
                onChange={(e) => setClaimRate(Number(e.target.value))}
              />
            </label>
            <label className="range" htmlFor="bounty-rm">
              <span>
                Illustrative brand credit <strong>RM {bountyRm}</strong>
              </span>
              <input
                id="bounty-rm"
                type="range"
                min={50}
                max={100}
                step={5}
                value={bountyRm}
                onChange={(e) => setBountyRm(Number(e.target.value))}
              />
            </label>
          </div>
          <p className="fine">
            <strong>Important caveats:</strong> No real brand has signed on yet, and the redemption
            rate and RM 70–90 credit are illustrative estimates (not sourced Malaysian rates). Coverage
            is bounded strictly by our top-20% backtest: {FLOOR_PCT}% if only flagged &lt;100d
            adoptions qualify, up to {CEIL_PCT}% if every long-stay pet were eventually adopted.
            Payouts would be operated by PetFinder.my or a partnered Malaysian NGO as clinic/food
            care credits — not cash to personal accounts — to stay aligned with rehoming policies
            and avoid payment-licensing risk.
          </p>
        </div>

        <div className="family-ask">
          <h3>2. Optional adoption-day gifts from new families</h3>
          <p>
            If 10% of ~{PLATFORM_ADOPTIONS_MONTH} monthly adopters give RM {FAMILIES_MONTH.giftRm} to
            whoever is next in line, about <strong>{tens(familiesMonth.reach)}</strong> a month
            reaches rescuers — a helpful bonus, not enough on its own.
          </p>
          <p className="fine">
            One in ten is our guess, and nobody in Malaysia has been asked yet. Staff at US shelters{' '}
            <a href="https://forum.maddiesfund.org/communities/community-home/digestviewer/viewthread?GroupId=205&MID=9455&CommunityKey=afce7f7a-fd5a-431e-9f2a-aaedc46a03d6">say on a shelter forum</a> that a tenth or more of
            their adopters give, mostly while paying the adoption fee. The day matters: in{' '}
            <a href="https://pubmed.ncbi.nlm.nih.gov/29437955/">a study of hospital patients</a>, each
            extra 30 days before asking cut the chance of a gift by 30%.
          </p>
        </div>

        <h3 className="guesses-title">3. Direct care gifts (per 1,000 ordinary visitors)</h3>
        <ul className="guesses">
          {ROWS.map(([name, guess]) => {
            const { total, fees, reach } = of(guess);
            const width = (n: number) => ({ width: `${(n / longest) * 100}%` });
            return (
              <li key={name}>
                <p>
                  <strong>{name}</strong> {guess.givers} people give RM {guess.giftRm}
                </p>
                <div className="flow" aria-hidden="true">
                  <span className="flow-reach" style={width(reach)} />
                  <span className="flow-fee" style={width(fees)} />
                  <span className="flow-host" style={width(HOSTING_RM)} />
                </div>
                <p>
                  <strong>{whole(reach)}</strong> of {whole(total)}
                </p>
              </li>
            );
          })}
        </ul>
        <ul className="flow-key">
          <li>
            <i className="flow-reach" /> Reaches rescuers
          </li>
          <li>
            <i className="flow-fee" /> Payment fees
          </li>
          <li>
            <i className="flow-host" /> Hosting and AI, RM {HOSTING_RM.toFixed(2)}
          </li>
        </ul>

        <div className="guess-own">
          <h3>Try your own visitor numbers</h3>
          <p aria-live="polite">
            <strong>{whole(mine.reach)}</strong> of {whole(mine.total)} would reach rescuers.
          </p>
        </div>
        <div className="cost-inputs">
          <label className="range" htmlFor="givers">
            <span>
              People who give, out of 1,000 <strong>{givers}</strong>
            </span>
            <input
              id="givers"
              type="range"
              min={2}
              max={150}
              value={givers}
              onChange={(e) => setGivers(Number(e.target.value))}
            />
          </label>
          <label className="range" htmlFor="gift">
            <span>
              Average gift <strong>RM {gift}</strong>
            </span>
            <input
              id="gift"
              type="range"
              min={8}
              max={80}
              value={gift}
              onChange={(e) => setGift(Number(e.target.value))}
            />
          </label>
          <div className="range">
            <span id="cost-rail">Paid by</span>
            <div className="seg" role="group" aria-labelledby="cost-rail">
              <button
                type="button"
                aria-pressed={rail === 'stripe_my'}
                onClick={() => setRail('stripe_my')}
              >
                Card or FPX
              </button>
              <button
                type="button"
                aria-pressed={rail === 'duitnow_qr'}
                onClick={() => setRail('duitnow_qr')}
              >
                DuitNow QR
              </button>
            </div>
          </div>
        </div>
        <p className="fine">
          These are estimates, not results. About 11 in 1,000 visitors give on animal charities’
          websites and 15 in 1,000 across all charities, according to{' '}
          <a href="https://www.2025.mrbenchmarks.com/website-performance.html">M+R Benchmarks 2025</a>.
          Those charities aren’t Malaysian, and their visitors came to see a charity, so ours could
          give less. The low guess of 5 is our own. Gift sizes are guesses too, within the RM 10 to
          RM 50{' '}
          <a href="https://thesun.my/news/increase-medical-crowdfunding-cases/">The Sun reports</a> for
          most donors to Malaysian medical crowdfunding.
        </p>
        <p className="fine">
          Card fees assume Stripe Malaysia at 3% + RM 1, and
          DuitNow QR at 0.5%, which is{' '}
          <a href="https://says.com/my/news/tng-ewallet-to-charge-merchants-fee-on-qr-payments">what Touch ’n Go charges merchants</a>{' '}
          from January 2027. Other providers may charge differently. Hosting is about US${HOSTING_USD.toFixed(2)} a month at RM {MYR_PER_USD} to the
          dollar. Most of that is everyone downloading the {DOWNLOAD_MB} MB photo model at an
          assumed US${TRAFFIC_USD_PER_GB} per GB, and some hosts don’t charge for traffic. The
          models run in the visitor’s browser, so there is no AI server to pay for. Monthly care
          gifts would be extra and aren’t counted above. Repeat billing adds 0.7% to the card fee.
        </p>
      </div>
    </section>
  );
}
