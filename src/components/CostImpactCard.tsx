import { Calculator, Coins, Server, TrendingUp } from 'lucide-react';

export function CostImpactCard() {
  return (
    <section className="card cost-card" aria-label="Operating Cost and Margin">
      <div className="card-header">
        <div>
          <h2>4. Operating Cost &amp; Unit Economics (per 1,000 Active Users / Month)</h2>
          <p className="muted">
            Built for the Budget Deployment Award: static hosting + 100% browser-local
            inference means shelters never face runaway GPU or LLM API bills.
          </p>
        </div>
        <span className="pill pill-sage">
          <Calculator size={14} /> Modeled Estimate
        </span>
      </div>

      <div className="econ-grid">
        <div className="econ-tile">
          <Server size={18} />
          <span className="muted small">Hosting + Inference Cost</span>
          <strong>$0.20 / mo</strong>
          <small className="muted">Static CDN (free tier) + $0 client-side ML</small>
        </div>

        <div className="econ-tile">
          <Coins size={18} />
          <span className="muted small">Micro-Sponsorship + Card</span>
          <strong>$145 / mo</strong>
          <small className="muted">3% conv. × 30 users × ~$4.85 avg (simulated)</small>
        </div>

        <div className="econ-tile">
          <TrendingUp size={18} />
          <span className="muted small">Sponsor Meal Pool</span>
          <strong>$45 / mo</strong>
          <small className="muted">Verified human game rounds (bot-filtered)</small>
        </div>

        <div className="econ-tile econ-highlight">
          <Calculator size={18} />
          <span className="muted small">Projected Net Margin</span>
          <strong>99.9%</strong>
          <small className="muted">~$190 gross raised vs. $0.20 infra cost</small>
        </div>
      </div>

      <p className="muted small" style={{ marginTop: 12 }}>
        Note: Payment processing fees (~2.9% + $0.30 on real Stripe transactions) are
        separate from hosting/inference cost. All donation and sponsor figures above
        are modeled estimates pending live shelter pilot data.
      </p>
    </section>
  );
}
