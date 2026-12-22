import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Download,
  Gift,
  Heart,
  Percent,
  Sparkles,
  X,
} from 'lucide-react';
import type { TwinMatch } from '../types';
import type { AnalyzedPetPhoto } from '../lib/imageBrowser';
import { downloadTradingCard } from '../lib/tradingCard';

interface SponsorPanelProps {
  match: TwinMatch;
  currentPhoto: AnalyzedPetPhoto;
  fundedOverrides: Record<string, number>;
  onCompleteFunding: (
    petId: string,
    milestoneIds: string[],
    amountRm: number,
  ) => void;
  onClose: () => void;
}

const CARD_ADDON_RM = 9;
type PaymentRail = 'stripe_my' | 'duitnow_qr';

function calcGatewayFeeRm(amountRm: number, rail: PaymentRail): number {
  if (amountRm <= 0) return 0;
  if (rail === 'duitnow_qr') return Number((amountRm * 0.005).toFixed(2));
  // Stripe Malaysia standard MYR domestic card / FPX: 3% + RM 1.00
  return Number((amountRm * 0.03 + 1.0).toFixed(2));
}

export function SponsorPanel({
  match,
  currentPhoto,
  fundedOverrides,
  onCompleteFunding,
  onClose,
}: SponsorPanelProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    match.pet.milestones[0] ? [match.pet.milestones[0].id] : [],
  );
  const [includeCardAddon, setIncludeCardAddon] = useState(true);
  const [rail, setRail] = useState<PaymentRail>('stripe_my');
  const [dedication, setDedication] = useState('');
  const [receiptMessage, setReceiptMessage] = useState<string | null>(null);

  function toggleMilestone(id: string) {
    setReceiptMessage(null);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  const chosenMilestones = match.pet.milestones.filter((m) =>
    selectedIds.includes(m.id),
  );
  const milestoneRm = chosenMilestones.reduce((sum, m) => sum + m.amountRm, 0);
  const totalRm = milestoneRm + (includeCardAddon ? CARD_ADDON_RM : 0);
  const totalUsd = Number((totalRm / 4.45).toFixed(2));
  const summaryLabel =
    chosenMilestones.map((m) => m.label).join(' + ') || 'PawTwin Collector Card';

  const feeRm = calcGatewayFeeRm(totalRm, rail);
  const feePct = totalRm > 0 ? Number(((feeRm / totalRm) * 100).toFixed(1)) : 0;
  const itemCount = chosenMilestones.length + (includeCardAddon ? 1 : 0);
  const unbundledStripeFee =
    chosenMilestones.reduce(
      (sum, m) => sum + calcGatewayFeeRm(m.amountRm, 'stripe_my'),
      0,
    ) + (includeCardAddon ? calcGatewayFeeRm(CARD_ADDON_RM, 'stripe_my') : 0);
  const bundleSavingsRm = Math.max(
    0,
    Number((unbundledStripeFee - feeRm).toFixed(2)),
  );

  const cleanDedication = dedication.trim();
  const cardNote = cleanDedication
    ? `In honor of ${cleanDedication} · Sponsored ${match.pet.name} (RM ${totalRm})`
    : `Sponsored "${summaryLabel}" · RM ${totalRm} (~$${totalUsd.toFixed(2)})`;

  function handlePay() {
    if (totalRm <= 0) return;
    onCompleteFunding(match.pet.id, selectedIds, totalRm);
    const honorBit = cleanDedication ? ` in honor of ${cleanDedication}` : '';
    setReceiptMessage(
      `Simulated payment confirmed: RM ${totalRm} (~$${totalUsd.toFixed(2)}) credited to ${match.pet.name}${honorBit} (${summaryLabel}) at ${match.pet.shelterName}.`,
    );
  }

  return (
    <section
      className="card sponsor-panel"
      aria-label="Toggleable Micro-Sponsorship Builder"
    >
      <div className="card-header">
        <div>
          <span className="pill pill-amber">Simulated Sandbox Checkout</span>
          <h2 style={{ marginTop: 8 }}>
            Build {match.pet.name}&apos;s Care Pack
          </h2>
          <p className="muted">
            Toggle any combination of care items. Bundling into one Care Pack
            slashes Malaysian gateway fees so more reaches {match.pet.shelterName}.
          </p>
        </div>
        <button
          type="button"
          className="icon-btn"
          aria-label="Close sponsorship panel"
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </div>

      <div className="pricing-split">
        <div className="module-list">
          {match.pet.milestones.map((m) => {
            const extra = fundedOverrides[`${match.pet.id}:${m.id}`] ?? 0;
            const funded = Math.min(m.goalCount, m.fundedCount + extra);
            const pct = Math.round((funded / m.goalCount) * 100);
            const active = selectedIds.includes(m.id);

            return (
              <label
                key={m.id}
                className={`module-row ${active ? 'module-row-active' : ''}`}
              >
                <div className="module-info">
                  <div className="module-title">
                    <strong>{m.label}</strong>
                    <span className="module-price tabular">
                      +RM {m.amountRm}{' '}
                      <small className="muted">
                        (${(m.amountRm / 4.45).toFixed(2)})
                      </small>
                    </span>
                  </div>
                  <div className="progress-track" aria-hidden="true">
                    <div className="progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="muted small tabular">
                    {funded}/{m.goalCount} funded ({pct}%)
                  </span>
                </div>
                <input
                  type="checkbox"
                  {...({ switch: '' } as Record<string, string>)}
                  className="paw-switch"
                  checked={active}
                  onChange={() => toggleMilestone(m.id)}
                  aria-label={`Include ${m.label} for RM ${m.amountRm}`}
                />
              </label>
            );
          })}

          <label
            className={`module-row ${includeCardAddon ? 'module-row-active' : ''}`}
          >
            <div className="module-info">
              <div className="module-title">
                <strong>
                  <Sparkles size={14} style={{ verticalAlign: 'middle' }} /> HD
                  PawTwin Collector Card
                </strong>
                <span className="module-price tabular">
                  +RM {CARD_ADDON_RM}{' '}
                  <small className="muted">
                    (${(CARD_ADDON_RM / 4.45).toFixed(2)})
                  </small>
                </span>
              </div>
              <p className="muted small">
                Downloadable PNG card pairing your pet&apos;s Pawpularity score
                with {match.pet.name}.
              </p>
            </div>
            <input
              type="checkbox"
              {...({ switch: '' } as Record<string, string>)}
              className="paw-switch"
              checked={includeCardAddon}
              onChange={(e) => {
                setReceiptMessage(null);
                setIncludeCardAddon(e.target.checked);
              }}
              aria-label="Include HD PawTwin Collector Card"
            />
          </label>

          <div className="dedication-box">
            <label htmlFor="dedication-input" className="dedication-label">
              <Gift size={14} /> Optional: Dedicate this Care Pack (printed on your card)
            </label>
            <input
              id="dedication-input"
              type="text"
              maxLength={42}
              value={dedication}
              onChange={(e) => setDedication(e.target.value)}
              placeholder="e.g., Grandma's cat Luna, or a friend who loves dogs"
              className="dedication-input"
            />
          </div>
        </div>

        <aside className="summary-panel" aria-label="Sponsorship Summary">
          <div>
            <span className="score-label">One-Time Micro-Sponsorship</span>
            <div className="summary-total-row" style={{ marginTop: 8 }}>
              <span className="summary-total">RM {totalRm}</span>
              <span className="muted tabular">~${totalUsd.toFixed(2)} USD</span>
            </div>
            <p className="muted small">
              {chosenMilestones.length} care{' '}
              {chosenMilestones.length === 1 ? 'item' : 'items'}
              {includeCardAddon ? ' + Collector Card' : ''} for{' '}
              <strong>{match.pet.name}</strong>
            </p>
          </div>

          <div className="fee-meter">
            <div className="fee-meter-head">
              <span className="small" style={{ fontWeight: 600 }}>
                <Percent size={13} style={{ verticalAlign: 'middle' }} /> Payment Rail
              </span>
              <div className="segmented" role="group" aria-label="Compare payment rail">
                <button
                  type="button"
                  className={rail === 'stripe_my' ? 'seg-active' : ''}
                  onClick={() => setRail('stripe_my')}
                >
                  Stripe MY
                </button>
                <button
                  type="button"
                  className={rail === 'duitnow_qr' ? 'seg-active' : ''}
                  onClick={() => setRail('duitnow_qr')}
                >
                  DuitNow QR
                </button>
              </div>
            </div>
            <p className="muted small tabular" style={{ margin: '6px 0 0' }}>
              Est. gateway fee: <strong>RM {feeRm.toFixed(2)} ({feePct}%)</strong>
              {bundleSavingsRm > 0 && itemCount >= 2 && (
                <span className="fee-saved">
                  {' '}· Saved RM {bundleSavingsRm.toFixed(2)} by bundling!
                </span>
              )}
            </p>
          </div>

          {receiptMessage ? (
            <div className="receipt-box" role="status">
              <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={18} /> Thank you!
              </strong>
              <p>{receiptMessage}</p>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => downloadTradingCard(currentPhoto, match, cardNote)}
              >
                <Download size={15} /> Download Collector Card PNG
              </button>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              <button
                type="button"
                className="btn-primary"
                disabled={totalRm <= 0}
                onClick={handlePay}
              >
                <Heart size={16} />{' '}
                {totalRm > 0
                  ? `Fund RM ${totalRm} (~$${totalUsd.toFixed(2)}) — Simulated`
                  : 'Select at least 1 item'}
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() =>
                  downloadTradingCard(
                    currentPhoto,
                    match,
                    cleanDedication
                      ? `In honor of ${cleanDedication} · PawTwin Preview`
                      : `PawTwin Preview Card for ${match.pet.name}`,
                  )
                }
              >
                <Download size={15} /> Preview Card PNG
              </button>
            </div>
          )}

          <ul className="included-list">
            <li>
              <Check size={15} /> 100% browser-local photo privacy ($0 infra)
            </li>
            <li>
              <Check size={15} /> Routes to {match.pet.shelterName}
            </li>
            <li>
              <Check size={15} /> Sandbox simulation — zero real card charges
            </li>
          </ul>
        </aside>
      </div>
    </section>
  );
}
