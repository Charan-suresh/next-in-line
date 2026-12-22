import { useCountUp, useInViewOnce } from '../hooks/useMotion';

const STATS = [
  { value: 14993, label: 'real PetFinder.my profiles analysed', format: (v: number) => Math.round(v).toLocaleString('en-US') },
  { value: 28, label: 'of rescues wait more than 100 days', format: (v: number) => `${Math.round(v)}%` },
  { value: 140, label: 'monthly food & care for one waiting dog', format: (v: number) => `RM ${Math.round(v)}` },
  { value: 0.2, label: 'hosting + AI cost per 1,000 users', format: (v: number) => `$${v.toFixed(2)}` },
];

function Stat({ value, label, format, active }: (typeof STATS)[number] & { active: boolean }) {
  const current = useCountUp(value, active);
  return (
    <div className="mission-stat">
      <strong className="tabular">{format(current)}</strong>
      <span>{label}</span>
    </div>
  );
}

export function MissionStats() {
  const [ref, inView] = useInViewOnce<HTMLElement>();

  return (
    <section ref={ref} className="mission-band reveal" aria-labelledby="mission-title">
      <div className="mission-copy">
        <span className="eyebrow eyebrow-light">Why it matters</span>
        <h2 id="mission-title">
          Every day a rescue waits, someone pays for their food out of pocket.
        </h2>
        <p>
          Most Malaysian rescuers are individuals covering vet bills themselves.
          PawTwin turns everyday pet-lover moments into steady, concrete funding —
          at a cost shelters can actually afford.
        </p>
      </div>
      <div className="mission-stats">
        {STATS.map((s) => (
          <Stat key={s.label} {...s} active={inView} />
        ))}
      </div>
    </section>
  );
}
