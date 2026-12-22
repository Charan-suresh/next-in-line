import { useState } from 'react';
import { CheckCircle2, Download, Heart, Sparkles, X } from 'lucide-react';
import type { FundingMilestone, TwinMatch } from '../types';
import type { AnalyzedPetPhoto } from '../lib/imageBrowser';
import { downloadTradingCard } from '../lib/tradingCard';

interface SponsorPanelProps {
  match: TwinMatch;
  currentPhoto: AnalyzedPetPhoto;
  fundedOverrides: Record<string, number>;
  onCompleteFunding: (
    petId: string,
    milestoneId: string,
    amountRm: number,
    includeCardAddon: boolean,
  ) => void;
  onClose: () => void;
}

const CARD_ADDON_RM = 9;
const CARD_ADDON_USD = 2;

export function SponsorPanel({
  match,
  currentPhoto,
  fundedOverrides,
  onCompleteFunding,
  onClose,
}: SponsorPanelProps) {
  const [selectedMilestoneId, setSelectedMilestoneId] = useState<string>(
    match.pet.milestones[0]?.id ?? '',
  );
  const [includeCardAddon, setIncludeCardAddon] = useState(true);
  const [receiptMessage, setReceiptMessage] = useState<string | null>(null);

  const milestone: FundingMilestone =
    match.pet.milestones.find((m) => m.id === selectedMilestoneId) ??
    match.pet.milestones[0];

  const totalRm = milestone.amountRm + (includeCardAddon ? CARD_ADDON_RM : 0);
  const totalUsd = Number(
    (milestone.amountUsd + (includeCardAddon ? CARD_ADDON_USD : 0)).toFixed(2),
  );

  function handlePay() {
    onCompleteFunding(match.pet.id, milestone.id, totalRm, includeCardAddon);
    setReceiptMessage(
      `Simulated payment confirmed: RM ${totalRm} (~$${totalUsd}) credited to ${match.pet.name}'s "${milestone.label}" jar at ${match.pet.shelterName}.`,
    );
  }

  return (
    <section className="card sponsor-panel" aria-label="Micro-Sponsorship Checkout">
      <div className="card-header">
        <div>
          <span className="pill pill-amber">Simulated Stripe Sandbox Checkout</span>
          <h2 style={{ marginTop: 8 }}>
            Sponsor {match.pet.name} — Concrete Micro-Units
          </h2>
          <p className="muted">
            No real charges are made in this hackathon demo. 100% of simulated
            proceeds route to {match.pet.shelterName}.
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

      <div className="milestone-grid">
        {match.pet.milestones.map((m) => {
          const extra = fundedOverrides[`${match.pet.id}:${m.id}`] ?? 0;
          const funded = Math.min(m.goalCount, m.fundedCount + extra);
          const pct = Math.round((funded / m.goalCount) * 100);
          return (
            <button
              key={m.id}
              type="button"
              className={`milestone-card ${selectedMilestoneId === m.id ? 'milestone-active' : ''}`}
              onClick={() => {
                setSelectedMilestoneId(m.id);
                setReceiptMessage(null);
              }}
            >
              <div className="milestone-top">
                <strong>{m.label}</strong>
                <span>
                  RM {m.amountRm} <small>(${m.amountUsd.toFixed(2)})</small>
                </span>
              </div>
              <div className="progress-track" aria-hidden="true">
                <div className="progress-fill" style={{ width: `${pct}%` }} />
              </div>
              <span className="muted small">
                {funded}/{m.goalCount} funded ({pct}%)
              </span>
            </button>
          );
        })}
      </div>

      <label className="addon-row">
        <input
          type="checkbox"
          checked={includeCardAddon}
          onChange={(e) => setIncludeCardAddon(e.target.checked)}
        />
        <div>
          <strong>
            <Sparkles size={14} /> Add HD PawTwin Collector Card (+RM {CARD_ADDON_RM}{' '}
            / +${CARD_ADDON_USD})
          </strong>
          <p className="muted small">
            Premium digital perk — download a shareable card pairing your pet&apos;s
            Pawpularity score with {match.pet.name}.
          </p>
        </div>
      </label>

      {receiptMessage ? (
        <div className="receipt-box" role="status">
          <CheckCircle2 size={20} />
          <div>
            <strong>Thank you!</strong>
            <p>{receiptMessage}</p>
          </div>
          <button
            type="button"
            className="btn-secondary"
            onClick={() =>
              downloadTradingCard(
                currentPhoto,
                match,
                `Sponsored "${milestone.label}" · RM ${totalRm} (~$${totalUsd})`,
              )
            }
          >
            <Download size={16} /> Download Card
          </button>
        </div>
      ) : (
        <div className="checkout-actions">
          <button type="button" className="btn-primary" onClick={handlePay}>
            <Heart size={16} /> Fund RM {totalRm} (~${totalUsd}) — Simulated
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() =>
              downloadTradingCard(
                currentPhoto,
                match,
                `PawTwin Preview Card for ${match.pet.name}`,
              )
            }
          >
            <Download size={16} /> Preview Card PNG
          </button>
        </div>
      )}
    </section>
  );
}
