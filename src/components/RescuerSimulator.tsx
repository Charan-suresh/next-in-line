import { useState } from 'react';
import { Sliders, Sparkles, TrendingDown } from 'lucide-react';
import { SHELTER_PETS } from '../data/shelterPets';
import { predictLongStayRisk, simulateLongStayRisk } from '../lib/scoring';

export function RescuerSimulator() {
  const [petId, setPetId] = useState(SHELTER_PETS[2].id); // Default: Shadow (215d)
  const [photoCount, setPhotoCount] = useState(7);
  const [fixBlur, setFixBlur] = useState(true);
  const [storyBoost, setStoryBoost] = useState(true);

  const pet = SHELTER_PETS.find((p) => p.id === petId) ?? SHELTER_PETS[0];
  const baseRisk = predictLongStayRisk(pet);
  const simRisk = simulateLongStayRisk(pet, {
    photoCount,
    fixBlur,
    storyWordBoost: storyBoost,
  });

  const basePct = Math.round(baseRisk.probabilityOver100Days * 100);
  const simPct = Math.round(simRisk.probabilityOver100Days * 100);
  const deltaPct = basePct - simPct;
  // Approximate expected care-cost savings over a 4-month shelter window
  const estSavingsRm = Math.max(
    0,
    Math.round(
      (baseRisk.probabilityOver100Days - simRisk.probabilityOver100Days) *
        baseRisk.estimatedMonthlyCostRm *
        4,
    ),
  );

  return (
    <section className="card sim-card" aria-label="Rescuer What-If Risk Simulator">
      <div className="card-header">
        <div>
          <span className="pill pill-sage">
            <Sliders size={13} /> Rescuer Copilot · Trained 13-Feature Model
          </span>
          <h2 style={{ marginTop: 8 }}>
            &ldquo;What-If&rdquo; Profile Upgrade Simulator
          </h2>
          <p className="muted">
            Our 14,993-pet study showed 0→7+ photos drops &gt;100d wait risk from
            62.5% to 17.4%. Slide below to see how profile upgrades reduce wait
            risk &amp; shelter food costs in real time.
          </p>
        </div>
      </div>

      <div className="sim-grid">
        <div className="sim-controls">
          <div className="sim-pet-bar" role="group" aria-label="Select rescue pet">
            {SHELTER_PETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`chip ${p.id === pet.id ? 'chip-active' : ''}`}
                onClick={() => setPetId(p.id)}
              >
                {p.name}
              </button>
            ))}
          </div>

          <label className="sim-slider-row">
            <span>
              Profile photos: <strong className="tabular">{photoCount}</strong>
            </span>
            <input
              type="range"
              min={0}
              max={10}
              value={photoCount}
              onChange={(e) => setPhotoCount(Number(e.target.value))}
            />
          </label>

          <label className="sim-toggle-row">
            <span>Fix photo blur (-3.20 pts in Pawpularity Ridge)</span>
            <input
              type="checkbox"
              {...({ switch: '' } as Record<string, string>)}
              className="paw-switch"
              checked={fixBlur}
              onChange={(e) => setFixBlur(e.target.checked)}
            />
          </label>

          <label className="sim-toggle-row">
            <span>Add richer personality story (3× description length)</span>
            <input
              type="checkbox"
              {...({ switch: '' } as Record<string, string>)}
              className="paw-switch"
              checked={storyBoost}
              onChange={(e) => setStoryBoost(e.target.checked)}
            />
          </label>
        </div>

        <div className="sim-output">
          <div className="sim-metric">
            <span className="score-label">Current &gt;100d Wait Risk</span>
            <strong className="tabular">{basePct}%</strong>
          </div>
          <div className="sim-metric sim-metric-after">
            <span className="score-label">After Profile Upgrade</span>
            <strong className="tabular">{simPct}%</strong>
            {deltaPct > 0 && (
              <span className="sim-delta tabular">
                <TrendingDown size={14} /> -{deltaPct} pts risk
              </span>
            )}
          </div>
          <div className="sim-savings">
            <Sparkles size={15} />
            <span>
              Projected shelter care savings for <strong>{pet.name}</strong>:{' '}
              <strong className="tabular">~RM {estSavingsRm}</strong> (~$
              {(estSavingsRm / 4.45).toFixed(2)}) over 4 months.
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
