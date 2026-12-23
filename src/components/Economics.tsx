import { useState } from 'react';
import { DOWNLOAD_MB } from './PhotoAppeal';
import { gatewayFeeRm, MYR_PER_USD, type PaymentRail } from '../lib/money';

const TRAFFIC_USD_PER_GB = 0.12;
// Worst case: all 1,000 people download the photo model, on a host that charges for traffic.
const HOSTING_USD = 0.2 + DOWNLOAD_MB * TRAFFIC_USD_PER_GB;
const HOSTING_RM = HOSTING_USD * MYR_PER_USD;
const whole = (n: number) => `RM ${Math.round(n).toLocaleString('en-US')}`;

export function Economics() {
  const [givers, setGivers] = useState(20);
  const [gift, setGift] = useState(30);
  const [rail, setRail] = useState<PaymentRail>('stripe_my');
  const total = givers * gift;
  const fees = givers * gatewayFeeRm(gift, rail);
  const reach = Math.max(0, total - fees - HOSTING_RM);
  const share = (n: number) => `${(n / total) * 100}%`;

  return (
    <section className="band white" id="costs" aria-labelledby="costs-title">
      <div className="costs">
        <header className="head">
          <h2 id="costs-title">
            About {whole(reach)} of {whole(total)} would reach rescuers
          </h2>
          <p>For 1,000 people using PawTwin in a month. Change the guesses to see what happens.</p>
        </header>

        <div className="flow" role="img" aria-label={`${whole(reach)} to rescuers, ${whole(fees)} payment fees, RM ${HOSTING_RM.toFixed(2)} hosting`}>
          <span className="flow-reach" style={{ width: share(reach) }} />
          <span className="flow-fee" style={{ width: share(fees) }} />
          <span className="flow-host" style={{ width: share(HOSTING_RM) }} />
        </div>
        <ul className="flow-key">
          <li>
            <i className="flow-reach" /> Rescuers <strong>{whole(reach)}</strong>
          </li>
          <li>
            <i className="flow-fee" /> Payment fees <strong>{whole(fees)}</strong>
          </li>
          <li>
            <i className="flow-host" /> Hosting and AI <strong>RM {HOSTING_RM.toFixed(2)}</strong>
          </li>
        </ul>

        <div className="cost-inputs">
          <label className="range" htmlFor="givers">
            <span>
              People who give, out of 1,000 <strong>{givers}</strong>
            </span>
            <input
              id="givers"
              type="range"
              min={2}
              max={50}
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
          These are estimates, not results. Card fees assume Stripe Malaysia at 3% + RM 1, and
          DuitNow at 0.5%. Hosting is about US${HOSTING_USD.toFixed(2)} a month at RM {MYR_PER_USD} to the
          dollar. Most of that is everyone downloading the {DOWNLOAD_MB} MB photo model at an
          assumed US${TRAFFIC_USD_PER_GB} per GB, and some hosts don’t charge for traffic. The
          models run in the visitor’s browser, so there is no AI server to pay for. Money from meal sponsors would be extra
          and isn’t counted.
        </p>
      </div>
    </section>
  );
}
