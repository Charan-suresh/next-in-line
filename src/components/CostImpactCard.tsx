import { Calculator, Coins, Server, TrendingUp } from 'lucide-react';

export function CostImpactCard() {
  return (
    <section className="card cost-card" aria-label="Operating Cost and Margin">
      <div className="card-header">
        <div>
          <h2>4. Operating Cost &amp; Unit Economics (per 1,000 Active Users / Month)</h2>
          <p className="muted">
            Built for the Budget Deployment Award: static hosting + 100% browser-local
            ML means shelters never face GPU or LLM API bills — and bundling Care Packs
            cuts Stripe Malaysia gateway fees by more than half.
          </p>
        </div>
        <span className="pill pill-sage">
          <Calculator size={14} /> Benchmark-Grounded
        </span>
      </div>

      <div className="econ-grid">
        <div className="econ-tile">
          <Server size={18} />
          <span className="muted small">Hosting + AI Inference</span>
          <strong>$0.20 / mo</strong>
          <small className="muted">Static CDN free tier + $0 browser-local inference</small>
        </div>

        <div className="econ-tile">
          <Coins size={18} />
          <span className="muted small">Care Pack Micro-Funding</span>
          <strong>$135 / mo</strong>
          <small className="muted">
            2.0% conv. (M+R 1.6% baseline) × 20 donors × RM 30 (~$6.74)
          </small>
        </div>

        <div className="econ-tile">
          <TrendingUp size={18} />
          <span className="muted small">Sponsor Meal Pool</span>
          <strong>$40 / mo</strong>
          <small className="muted">Bot-filtered Match the Personality rounds</small>
        </div>

        <div className="econ-tile econ-highlight">
          <Calculator size={18} />
          <span className="muted small">Net After Infra &amp; Fees</span>
          <strong>~$166 / mo</strong>
          <small className="muted">
            95% net margin (bundling cuts Stripe MY fee from 15.5% → 6.3%)
          </small>
        </div>
      </div>

      <p className="muted small" style={{ marginTop: 12 }}>
        Sources &amp; transparency: Conversion anchored to M+R Benchmarks (1.6% overall
        nonprofit site conversion). Stripe Malaysia standard MYR rate is 3% + RM 1.00
        (domestic card/FPX): a single RM 8 donation loses 15.5% to fees, whereas
        bundling a RM 30 Care Pack drops fees to 6.3% (~$8.50/mo across 20 donors);
        local DuitNow QR / Billplz rails reduce this further. All payouts in this demo
        are simulated.
      </p>
    </section>
  );
}
