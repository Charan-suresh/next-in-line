import { useState } from 'react';
import { DOWNLOAD_MB } from './PhotoAppeal';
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
/** 100 is our guess; the RM 20 matches the middle guess for visitors. */
const FAMILIES: Guess = { givers: 100, giftRm: 20 };

export function Economics() {
  const [givers, setGivers] = useState<number>(INCOME.middle.givers);
  const [gift, setGift] = useState<number>(INCOME.middle.giftRm);
  const [rail, setRail] = useState<PaymentRail>('stripe_my');
  const of = (guess: Guess) => income(guess, rail, HOSTING_RM);
  const longest = of(INCOME.high).total;
  const families = income(FAMILIES, rail, 0);
  const mine = of({ givers, giftRm: gift });

  return (
    <section className="band paper" id="costs" aria-labelledby="costs-title">
      <div className="costs">
        <header className="head">
          <h2 id="costs-title">
            {tens(of(INCOME.low).reach)} to {tens(of(INCOME.high).reach)} could reach rescuers
          </h2>
          <p>
            For every 1,000 ordinary visitors in a month. Our middle guess is about{' '}
            {tens(of(INCOME.middle).reach)}.
          </p>
        </header>

        <div className="family-ask">
          <h3>And if new families are asked?</h3>
          <p>
            If 100 of every 1,000 gave RM {FAMILIES.giftRm}, <strong>{tens(families.reach)}</strong> would
            reach rescuers.
          </p>
          <p className="fine">
            One in ten is our guess, and nobody in Malaysia has been asked yet. Staff at US shelters{' '}
            <a href="https://forum.maddiesfund.org/communities/community-home/digestviewer/viewthread?GroupId=205&MID=9455&CommunityKey=afce7f7a-fd5a-431e-9f2a-aaedc46a03d6">say on a shelter forum</a> that a tenth or more of
            their adopters give, mostly while paying the adoption fee. The day matters: in{' '}
            <a href="https://pubmed.ncbi.nlm.nih.gov/29437955/">a study of hospital patients</a>, each
            extra 30 days before asking cut the chance of a gift by 30%.
          </p>
        </div>

        <h3 className="guesses-title">Everyone else who visits</h3>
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
          <h3>Try your own numbers</h3>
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
          models run in the visitor’s browser, so there is no AI server to pay for. Money from meal sponsors and
          monthly gifts would be extra and isn’t counted. Repeat billing adds 0.7% to the card fee.
        </p>
      </div>
    </section>
  );
}
