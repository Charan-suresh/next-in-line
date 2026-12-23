import { useEffect, useRef, useState } from 'react';
import { Download, Heart } from 'lucide-react';
import type { TwinMatch } from '../types';
import type { AnalyzedPetPhoto } from '../lib/imageBrowser';
import { CARD_PRICE_RM, fundedCount, gatewayFeeRm, rm, type PaymentRail } from '../lib/money';
import { downloadCard, renderTradingCard } from '../lib/tradingCard';

interface CarePackProps {
  match: TwinMatch;
  /** Null on a shared page until the giver adds their own pet's photo. */
  photo: AnalyzedPetPhoto | null;
  photoError?: string;
  onAddPhoto?: () => void;
  funded: Record<string, number>;
  onPaid: (petId: string, milestoneIds: string[], amountRm: number) => void;
}

interface Receipt {
  lines: { label: string; amount: number }[];
  total: number;
  fee: number;
  dedication: string;
  hasCard: boolean;
}

export function CarePack({ match, photo, photoError, onAddPhoto, funded, onPaid }: CarePackProps) {
  const { pet } = match;
  const isFull = (id: string) => {
    const m = pet.milestones.find((x) => x.id === id)!;
    return fundedCount(pet, m, funded) >= m.goalCount;
  };
  const [picked, setPicked] = useState<string[]>(() => {
    const first = pet.milestones.find((m) => !isFull(m.id));
    return first ? [first.id] : [];
  });
  const [cardOn, setWantsCard] = useState(true);
  const wantsCard = cardOn && photo !== null;
  const [rail, setRail] = useState<PaymentRail>('stripe_my');
  const [dedication, setDedication] = useState('');
  const [paid, setPaid] = useState<Receipt | null>(null);
  const cardRef = useRef<HTMLCanvasElement>(null);
  const receiptRef = useRef<HTMLDivElement>(null);

  const chosen = pet.milestones.filter((m) => picked.includes(m.id) && !isFull(m.id));
  const draftLines = chosen.map((m) => ({ label: m.label, amount: m.amountRm }));
  if (wantsCard) draftLines.push({ label: 'Twin card', amount: CARD_PRICE_RM });
  const draftTotal = draftLines.reduce((s, l) => s + l.amount, 0);
  const receipt: Receipt = paid ?? {
    lines: draftLines,
    total: draftTotal,
    fee: gatewayFeeRm(draftTotal, rail),
    dedication: dedication.trim(),
    hasCard: wantsCard,
  };
  const separateFees = receipt.lines.reduce((s, l) => s + gatewayFeeRm(l.amount, 'stripe_my'), 0);
  const saved = separateFees - receipt.fee;

  const note = receipt.dedication
    ? `For ${receipt.dedication}`
    : `Helped with ${receipt.lines[0]?.label.toLowerCase() ?? 'care'}`;
  useEffect(() => {
    if (!receipt.hasCard || !cardRef.current || !photo) return;
    renderTradingCard(cardRef.current, photo, match, note).catch(() => undefined);
  }, [receipt.hasCard, photo, match, note]);

  function pay() {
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
    <section className="band pine" id="help" aria-labelledby="help-title">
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

          <fieldset disabled={Boolean(paid)}>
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
              <span className="need-name">Twin card</span>
              <span className="need-price">{rm(CARD_PRICE_RM)}</span>
              <span className="need-note">
                {photo.label} and {pet.name} together, to download and share
              </span>
            </label> : (
              <div className="need-add">
                <p>
                  Have a pet? Add their photo for a card of the two together, {rm(CARD_PRICE_RM)}. The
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
              <div className="seg seg-on-pine" role="group" aria-labelledby="rail-label">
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
          <div
            className={`receipt ${paid ? 'is-paid' : ''}`}
            ref={receiptRef}
            tabIndex={-1}
            role="status"
          >
            <h3>{paid ? `Thank you from ${pet.name}` : 'Your receipt'}</h3>
            <table>
              <tbody>
                {receipt.lines.map((l) => (
                  <tr key={l.label}>
                    <th scope="row">{l.label}</th>
                    <td>{rm(l.amount)}</td>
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
            {paid && <p className="stamp">Paid · demo</p>}
          </div>

          {paid ? (
            <button type="button" className="btn btn-line" onClick={() => setPaid(null)}>
              Help {pet.name} again
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-marigold btn-wide"
              disabled={draftTotal <= 0}
              onClick={pay}
            >
              <Heart size={20} aria-hidden="true" />
              {draftTotal > 0 ? `Pay ${rm(draftTotal)}` : 'Choose something to pay for'}
            </button>
          )}
          <p className="fine">Demo checkout. No card is charged and no money moves.</p>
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
            {paid ? (
              <button
                type="button"
                className="btn btn-marigold"
                onClick={() => cardRef.current && downloadCard(cardRef.current, pet.name)}
              >
                <Download size={18} aria-hidden="true" /> Download card
              </button>
            ) : (
              <p className="fine">Your card, ready to download after you pay.</p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
