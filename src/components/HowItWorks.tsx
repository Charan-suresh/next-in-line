import { Camera, HandHeart, Sparkles } from 'lucide-react';

const STEPS = [
  {
    icon: Camera,
    title: 'Snap',
    body: 'Upload a photo of your cat or dog. A tiny on-device model scores it in milliseconds — nothing leaves your phone.',
  },
  {
    icon: Sparkles,
    title: 'Match',
    body: 'We pair them with a look-alike rescue, nudging overlooked seniors and long-stayers to the front of the line.',
  },
  {
    icon: HandHeart,
    title: 'Fund',
    body: 'Toggle concrete care — a week of kibble, a vaccine, a vet visit — and watch their progress bar fill.',
  },
];

export function HowItWorks() {
  return (
    <section className="how-section" aria-labelledby="how-title">
      <div className="section-heading reveal">
        <span className="eyebrow">How PawTwin works</span>
        <h2 id="how-title">Three taps from cuddle to care.</h2>
      </div>
      <ol className="how-steps">
        {STEPS.map(({ icon: Icon, title, body }, i) => (
          <li
            key={title}
            className="how-step reveal"
            style={{ ['--i' as string]: i }}
          >
            <span className="how-step-num tabular">0{i + 1}</span>
            <span className="how-step-icon" aria-hidden="true">
              <Icon size={22} />
            </span>
            <h3>{title}</h3>
            <p>{body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
