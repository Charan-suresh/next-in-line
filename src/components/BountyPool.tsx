import { useState } from 'react';
import { ArrowRight, Check, ShieldAlert, ShieldCheck, Ticket, X } from 'lucide-react';
import { SHELTER_PETS } from '../data/shelterPets';
import {
  BOUNTY_BACKTEST,
  bountyForPet,
  evaluateBountyClaim,
  type BountyClaimVerdict,
} from '../lib/bounty';
import { rm } from '../lib/money';
import { homePath } from '../lib/share';

type GuardScenario = 'genuine' | 'unverified' | 'farm';

const pct = (n: number) => `${Math.round(n * 100)}%`;

const SCENARIO_LABELS: { id: GuardScenario; label: string }[] = [
  { id: 'genuine', label: 'Real adoption' },
  { id: 'unverified', label: 'No adopter scan' },
  { id: 'farm', label: 'Fake-listing farm' },
];

export function BountyPool({ onSponsor }: { onSponsor: (petId: string) => void }) {
  const [petId, setPetId] = useState(SHELTER_PETS[0].id);
  const [scenario, setScenario] = useState<GuardScenario>('genuine');

  const pet = SHELTER_PETS.find((p) => p.id === petId) ?? SHELTER_PETS[0];
  const bounty = bountyForPet(pet);
  const testAmount = bounty.eligible ? bounty.bountyRm : 80;

  const verdict: BountyClaimVerdict = evaluateBountyClaim(
    scenario === 'genuine'
      ? {
          bountyRm: testAmount,
          adopterVoucherScanned: true,
          alreadyClaimed: false,
          listingAgeDays: Math.max(14, pet.daysWaiting),
          rescuerClaimsLast7Days: 0,
          claimSeconds: 18,
          pointerMoved: true,
        }
      : scenario === 'unverified'
        ? {
            bountyRm: testAmount,
            adopterVoucherScanned: false,
            alreadyClaimed: false,
            listingAgeDays: Math.max(14, pet.daysWaiting),
            rescuerClaimsLast7Days: 0,
            claimSeconds: 14,
            pointerMoved: true,
          }
        : {
            bountyRm: testAmount,
            adopterVoucherScanned: true,
            alreadyClaimed: false,
            listingAgeDays: 1,
            rescuerClaimsLast7Days: 4,
            claimSeconds: 1,
            pointerMoved: false,
          },
  );

  const { waitModel, oldest, random } = BOUNTY_BACKTEST.policies;

  return (
    <section className="band paper" id="bounties" aria-labelledby="bounties-title">
      <header className="head">
        <h2 id="bounties-title">Brands cover vet recovery so adoptions stay RM 0</h2>
        <p>
          In PetFinder.my’s data, half of all long-stay pets are already vaccinated or sterilized —
          yet asking RM 51–150 upfront to recover vet bills pushes local-dog stalls from{' '}
          <strong>42% to 55%</strong>. We redirect pet-brand customer-acquisition budgets into{' '}
          <strong>Welcome Home Bounties</strong>: adopters keep RM 0 upfront + get a free starter
          voucher, and brands reimburse the rescuer on verified handover.
        </p>
      </header>

      <div className="bounty-grid">
        <div className="bounty-pick">
          <div className="thumbs" role="group" aria-label="Check a rescue’s Welcome Bounty">
            {SHELTER_PETS.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={p.id === pet.id}
                onClick={() => setPetId(p.id)}
              >
                <img src={p.photoUrl} alt="" width={40} height={40} />
                {p.name}
              </button>
            ))}
          </div>

          <article className="ticket" key={pet.id}>
            <div className="ticket-stub">
              <strong>{bounty.eligible ? rm(bounty.bountyRm) : 'RM 0'}</strong>
              <span>{bounty.eligible ? 'Welcome Bounty' : 'Standard listing'}</span>
            </div>
            <div className="ticket-body">
              <h3>{pet.name}</h3>
              <p className="fine">
                {pet.shelterName} · {pet.state} · waited {pet.daysWaiting} days
              </p>

              {bounty.eligible && bounty.brand ? (
                <>
                  <dl className="facts">
                    <div>
                      <dt>Funded by ({bounty.brand.category})</dt>
                      <dd>{bounty.brand.name}</dd>
                    </div>
                    <div>
                      <dt>Free adopter starter voucher</dt>
                      <dd className="seen">{bounty.brand.voucherLabel}</dd>
                    </div>
                    <div>
                      <dt>Voucher value / demo code</dt>
                      <dd>
                        {rm(bounty.brand.voucherValueRm)} · {bounty.voucherCode}
                      </dd>
                    </div>
                    <div>
                      <dt>How it fixes the fee trap</dt>
                      <dd className="seen">{bounty.feeSummary}</dd>
                    </div>
                    <div>
                      <dt>Why {pet.name} gets a bounty</dt>
                      <dd className="seen">{bounty.reason}</dd>
                    </div>
                  </dl>
                  <div className="actions">
                    <a className="btn btn-main" href={homePath(pet.id)}>
                      <Ticket size={18} aria-hidden="true" /> Try {pet.name}’s adoption-day claim{' '}
                      <ArrowRight size={18} aria-hidden="true" />
                    </a>
                    <button
                      type="button"
                      className="btn btn-ink"
                      onClick={() => onSponsor(pet.id)}
                    >
                      Fund care while {pet.name} waits
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p>{bounty.reason}</p>
                  <p className="fine">
                    Scarce brand budgets stay reserved for pets likely to wait over 100 days.
                    Adopters still meet who is next in line.
                  </p>
                  <div className="actions">
                    <a className="btn btn-main" href={homePath(pet.id)}>
                      Open {pet.name}’s family page <ArrowRight size={18} aria-hidden="true" />
                    </a>
                    <button
                      type="button"
                      className="btn btn-ink"
                      onClick={() => onSponsor(pet.id)}
                    >
                      Help {pet.name}
                    </button>
                  </div>
                </>
              )}
            </div>
          </article>
        </div>

        <div className="bounty-right">
          <div className="bounty-proof">
            <h3>Why let the model allocate the pool?</h3>
            <p>
              Tested across{' '}
              <strong>{BOUNTY_BACKTEST.rows.toLocaleString('en-US')}</strong> past PetFinder.my
              listings and{' '}
              <strong>{BOUNTY_BACKTEST.rescuers.toLocaleString('en-US')}</strong> unseen rescuers,
              funding the top {pct(BOUNTY_BACKTEST.budgetShare)} of listings:
            </p>
            <ul className="bounty-bars">
              <li>
                <div>
                  <strong>Wait Model (top 20%)</strong>
                  <span>
                    {pct(waitModel.longWaitShare)} waited &gt;100 days ·{' '}
                    {pct(waitModel.smallRescuerShare)} small rescuers ·{' '}
                    <strong>{waitModel.liftVsRandom.toFixed(2)}×</strong>
                  </span>
                </div>
                <div className="bar-track" aria-hidden="true">
                  <span className="bar-main" style={{ width: `${waitModel.longWaitShare * 100}%` }} />
                </div>
              </li>
              <li>
                <div>
                  <strong>Oldest listed first</strong>
                  <span>
                    {pct(oldest.longWaitShare)} waited &gt;100 days ·{' '}
                    {pct(oldest.smallRescuerShare)} small rescuers ·{' '}
                    {oldest.liftVsRandom.toFixed(2)}×
                  </span>
                </div>
                <div className="bar-track" aria-hidden="true">
                  <span style={{ width: `${oldest.longWaitShare * 100}%` }} />
                </div>
              </li>
              <li>
                <div>
                  <strong>Spread evenly (random)</strong>
                  <span>
                    {pct(random.longWaitShare)} waited &gt;100 days ·{' '}
                    {pct(random.smallRescuerShare)} small rescuers · 1.00×
                  </span>
                </div>
                <div className="bar-track" aria-hidden="true">
                  <span style={{ width: `${random.longWaitShare * 100}%` }} />
                </div>
              </li>
            </ul>
            <p className="fine">
              95% confidence gain over random: +{Math.round(BOUNTY_BACKTEST.gain95[0] * 100)} to +
              {Math.round(BOUNTY_BACKTEST.gain95[1] * 100)} percentage points (rescuer-clustered
              bootstrap).
            </p>
          </div>

          <div className="bounty-guard">
            <h3>Built for Malaysia’s post-2024 QR scam reality</h3>
            <p>
              After fake DuitNow QR codes hit Malaysian animal shelters in 2024, donors and brands
              need verification before paying an unfamiliar 1-pet rescuer. Clicking “Adopted” alone
              pays RM 0 — payouts wait for two-party handover proof (adopter voucher scan) plus age,
              weekly pace and cadence checks.
            </p>
            <div className="seg" role="group" aria-label="Test bounty fraud scenarios">
              {SCENARIO_LABELS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={scenario === s.id}
                  onClick={() => setScenario(s.id)}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <div className={`guard-result is-${verdict.status}`} role="status">
              <p className="guard-head">
                {verdict.status === 'released' ? (
                  <ShieldCheck size={20} aria-hidden="true" />
                ) : (
                  <ShieldAlert size={20} aria-hidden="true" />
                )}
                <strong>{verdict.summary}</strong>
              </p>
              <ul className="guard-checks">
                {verdict.checks.map((c) => (
                  <li key={c.id} className={c.passed ? 'ok' : 'fail'}>
                    {c.passed ? (
                      <Check size={16} aria-hidden="true" />
                    ) : (
                      <X size={16} aria-hidden="true" />
                    )}
                    <span>
                      <strong>{c.label}:</strong> {c.detail}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <p className="fine">
              PawsVet Clinic, KibbleCare MY and FurShield MY are made-up brands for this demo. No
              real voucher or bank transfer is issued here.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
