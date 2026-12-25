import { useEffect, useRef, useState } from 'react';
import { Download, Heart, Share2 } from 'lucide-react';
import type { TwinMatch } from '../types';
import type { AnalyzedPetPhoto } from '../lib/imageBrowser';
import { CARD_PRICE_RM, fundedCount, gatewayFeeRm, rm, type PaymentRail } from '../lib/money';
import { MONTHLY_AMOUNTS, monthlyFeeRm } from '../lib/monthly';
import type { Monthly } from '../lib/saved';
import { nextMessage, twinMessage, twinPath } from '../lib/share';
import { canShareCard, downloadCard, renderTradingCard, shareCard } from '../lib/tradingCard';
import { MonthlyGift } from './MonthlyGift';
import { WhatsApp } from './ShareButton';

interface CarePackProps {
  match: TwinMatch;
  /** The pet whose adoption brought the giver here, on a family's page. */
  home?: string;
  homePath?: string;
  /** Null on a shared page until the giver adds their own pet's photo. */
  photo: AnalyzedPetPhoto | null;
  photoError?: string;
  onAddPhoto?: () => void;
  funded: Record<string, number>;
  onPaid: (petId: string, milestoneIds: string[], amountRm: number) => void;
  monthly: Monthly;
  /** Everything after `#pet=`, on a rescuer's shared page. */
  code?: string;
  onMonthly?: () => void;
  next?: { name: string; go: () => void };
}

interface Receipt {
  lines: { label: string; amount: number }[];
  total: number;
  fee: number;
  dedication: string;
  hasCard: boolean;
}

export function CarePack({ match, home, homePath, photo, photoError, onAddPhoto, funded, onPaid, monthly, code, onMonthly, next }: CarePackProps) {
  const { pet } = match;
  const cardName = home ? 'Card of the two' : 'Twin card';
  const pledge = monthly.pledges.find((p) => p.petId === pet.id);
  const [isMonthly, setMonthly] = useState(Boolean(pledge));
  const [each, setEach] = useState(20);
  const isFull = (id: string) => {
    const m = pet.milestones.find((x) => x.id === id)!;
    return fundedCount(pet, m, funded) >= m.goalCount;
  };
  const [picked, setPicked] = useState<string[]>(() => {
    const first = pet.milestones.find((m) => !isFull(m.id));
    return first ? [first.id] : [];
  });
  const [cardOn, setWantsCard] = useState(!home); // a new family isn't sold extras by default
  const wantsCard = cardOn && photo !== null;
  const [rail, setRail] = useState<PaymentRail>('stripe_my');
  const [dedication, setDedication] = useState('');
  const [paid, setPaid] = useState<Receipt | null>(null);
  const cardRef = useRef<HTMLCanvasElement>(null);
  const receiptRef = useRef<HTMLDivElement>(null);

  const chosen = pet.milestones.filter((m) => picked.includes(m.id) && !isFull(m.id));
  const draftLines = chosen.map((m) => ({ label: m.label, amount: m.amountRm }));
  if (wantsCard) draftLines.push({ label: cardName, amount: CARD_PRICE_RM });
  const draftTotal = draftLines.reduce((s, l) => s + l.amount, 0);
  const mine = photo?.samplePetId ? photo.label : null;
  const message = home ? nextMessage(home, pet) : twinMessage(mine, pet);
  const path = homePath ?? twinPath(pet.id);
  /** Made-up rescues have a page to link to, and the message says they're still waiting. */
  const sharable = !pet.id.startsWith('own-') && !(isMonthly && pledge?.ended);
  const receipt: Receipt = isMonthly
    ? {
        lines: [{ label: 'Monthly gift', amount: each }, ...(photo ? [{ label: `${cardName}, included`, amount: 0 }] : [])],
        total: each,
        fee: monthlyFeeRm(each),
        dedication: dedication.trim(),
        hasCard: photo !== null,
      }
    : paid ?? {
    lines: draftLines,
    total: draftTotal,
    fee: gatewayFeeRm(draftTotal, rail),
    dedication: dedication.trim(),
    hasCard: wantsCard,
  };
  const separateFees = receipt.lines.reduce((s, l) => s + gatewayFeeRm(l.amount, 'stripe_my'), 0);
  const saved = isMonthly ? 0 : separateFees - receipt.fee;
  const done = isMonthly ? Boolean(pledge) : Boolean(paid);

  const note = receipt.dedication
    ? `For ${receipt.dedication}`
    : isMonthly
      ? 'Staying with them until they’re home'
      : `Helped with ${receipt.lines[0]?.label.toLowerCase() ?? 'care'}`;
  useEffect(() => {
    if (!receipt.hasCard || !cardRef.current || !photo) return;
    renderTradingCard(cardRef.current, photo, match, note).catch(() => undefined);
  }, [receipt.hasCard, photo, match, note]);

  function pay() {
    if (isMonthly) {
      monthly.start(pet, each, code);
      onMonthly?.();
      return;
    }
    if (draftTotal <= 0) return;
    setPaid(receipt);
    onPaid(
      pet.id,
      chosen.map((m) => m.id),
      draftTotal,
    );
    requestAnimationFrame(() => receiptRef.current?.focus({ preventScroll: true }));
  }

  return (
    <section className="band night" id="help" aria-labelledby="help-title">
      <div className="pack">
        <div className="pack-pick">
          <div className="pack-pet">
            <img src={pet.photoUrl} alt={`${pet.name}, ${pet.breed}`} width={512} height={512} />
            <div>
              <h2 id="help-title">What {pet.name} needs</h2>
              <p>
                Goes to {pet.shelterName}. {pet.name} has waited {pet.daysWaiting} days.
              </p>
            </div>
          </div>

          <div className="seg seg-on-night how-often" role="group" aria-label="How often to give">
            <button type="button" aria-pressed={!isMonthly} onClick={() => setMonthly(false)}>Give once</button>
            <button type="button" aria-pressed={isMonthly} onClick={() => setMonthly(true)}>Monthly until home</button>
          </div>

          {isMonthly && (
            <div className="monthly">
              <p>
                {pledge
                  ? `${rm(pledge.amountRm)} a month toward ${pet.name}’s food and care.`
                  : `Stay with ${pet.name} until someone adopts them. The gift goes toward food and care, stops by itself on adoption day, and you can stop sooner.`}
              </p>
              {!pledge && (
                <div className="field-row">
                  <span id="each-label">Every month</span>
                  <div className="seg seg-on-night" role="group" aria-labelledby="each-label">
                    {MONTHLY_AMOUNTS.map((n) => (
                      <button key={n} type="button" aria-pressed={each === n} onClick={() => setEach(n)}>{rm(n)}</button>
                    ))}
                  </div>
                </div>
              )}
              {!pledge && <p className="fine">Monthly gifts are by card, because FPX can’t repeat a payment.</p>}
            </div>
          )}

          <fieldset disabled={Boolean(paid)} hidden={isMonthly}>
            <legend className="sr-only">Choose what to pay for</legend>
            {pet.milestones.map((m) => {
              const done = fundedCount(pet, m, funded);
              const full = done >= m.goalCount;
              return (
                <label key={m.id} className="need">
                  <input
                    id={`need-${m.id}`}
                    type="checkbox"
                    checked={picked.includes(m.id) && !full}
                    disabled={full}
                    onChange={() =>
                      setPicked((p) =>
                        p.includes(m.id) ? p.filter((x) => x !== m.id) : [...p, m.id],
                      )
                    }
                  />
                  <span className="need-name">{m.label}</span>
                  <span className="need-price">{full ? 'Fully funded' : rm(m.amountRm)}</span>
                  <span className="pips" role="img" aria-label={`${done} of ${m.goalCount} funded`}>
                    {Array.from({ length: m.goalCount }, (_, i) => (
                      <i key={i} className={i < done ? 'on' : ''} />
                    ))}
                  </span>
                </label>
              );
            })}
            {photo ? <label className="need">
              <input
                id="need-card"
                type="checkbox"
                checked={wantsCard}
                onChange={(e) => setWantsCard(e.target.checked)}
              />
              <span className="need-name">{cardName}</span>
              <span className="need-price">{rm(CARD_PRICE_RM)}</span>
              <span className="need-note">
                {photo.label} and {pet.name} together, to download and share
              </span>
            </label> : (
              <div className="need-add">
                <p>
                  {home ? `Add a photo of ${home}` : 'Have a pet? Add their photo'} for a card of the two together, {rm(CARD_PRICE_RM)}. The
                  photo stays on your device.
                </p>
                <button type="button" className="btn btn-line" onClick={onAddPhoto}>Add their photo</button>
              </div>
            )}
            {photoError && <p className="error" role="alert">{photoError}</p>}
            <label className="field-row" htmlFor="dedication">
              <span>Who is this for? (optional)</span>
              <input
                id="dedication"
                type="text"
                maxLength={42}
                value={dedication}
                placeholder="Grandma’s cat Luna"
                onChange={(e) => setDedication(e.target.value)}
              />
            </label>
            <div className="field-row">
              <span id="rail-label">Pay with</span>
              <div className="seg seg-on-night" role="group" aria-labelledby="rail-label">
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
          </fieldset>
        </div>

        <div className="pack-out">
          {isMonthly && pledge ? <MonthlyGift pet={pet} pledge={pledge} monthly={monthly} next={next} /> : <>
          <div
            className={`receipt ${done ? 'is-paid' : ''}`}
            ref={receiptRef}
            tabIndex={-1}
            role="status"
          >
            <h3>{isMonthly ? 'Each month' : paid ? `Thank you from ${pet.name}` : 'Your gift'}</h3>
            <table>
              <tbody>
                {receipt.lines.map((l) => (
                  <tr key={l.label}>
                    <th scope="row">{l.label}</th>
                    <td>{l.amount ? rm(l.amount) : 'Free'}</td>
                  </tr>
                ))}
                <tr className="rule">
                  <th scope="row">Payment fee</th>
                  <td>−{rm(receipt.fee)}</td>
                </tr>
                <tr className="reach">
                  <th scope="row">Reaches the rescuer</th>
                  <td>{rm(Math.max(0, receipt.total - receipt.fee))}</td>
                </tr>
              </tbody>
            </table>
            {saved > 0.05 && receipt.lines.length > 1 && (
              <p className="fine">
                Paying once saves {rm(saved)} in fees compared with {receipt.lines.length} separate
                card payments.
              </p>
            )}
            {done && <p className="stamp">Paid · demo</p>}
          </div>

          {done ? (
            <button type="button" className="btn btn-line" onClick={() => setPaid(null)}>
              Help {pet.name} again
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-main btn-wide"
              disabled={receipt.total <= 0}
              onClick={pay}
            >
              <Heart size={20} aria-hidden="true" />
              {isMonthly ? `Give ${rm(each)} a month` : draftTotal > 0 ? `Pay ${rm(draftTotal)}` : 'Choose something to pay for'}
            </button>
          )}
          <p className="fine">Demo checkout: no card is charged.</p>
          </>}
          {done && sharable && <WhatsApp message={message} path={path} />}
        </div>

        {receipt.hasCard && photo && (
          <div className="pack-card">
            <canvas
              ref={cardRef}
              width={1080}
              height={1350}
              role="img"
              aria-label={`Card showing ${photo.label} and ${pet.name} side by side`}
            />
            {done ? (
              <div className="actions">
                {canShareCard() && (
                  <button
                    type="button"
                    className="btn btn-main"
                    onClick={() =>
                      cardRef.current &&
                      void shareCard(cardRef.current, pet.name, sharable ? `${message}\n${window.location.origin}${path}` : `${mine ?? 'My pet'} & ${pet.name}`)
                    }
                  >
                    <Share2 size={18} aria-hidden="true" /> Share the card
                  </button>
                )}
                <button
                  type="button"
                  className={`btn ${canShareCard() ? 'btn-line' : 'btn-main'}`}
                  onClick={() => cardRef.current && downloadCard(cardRef.current, pet.name)}
                >
                  <Download size={18} aria-hidden="true" /> Download card
                </button>
              </div>
            ) : (
              <p className="fine">Your card, ready to download {isMonthly ? 'once you start' : 'after you pay'}.</p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
