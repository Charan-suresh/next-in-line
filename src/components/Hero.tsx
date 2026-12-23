import { Camera } from 'lucide-react';
import { HeroField } from './HeroField';

export function Hero({ onAddPhoto }: { onAddPhoto: () => void }) {
  return (
    <section className="band blue hero" aria-labelledby="hero-title">
      <div className="hero-copy">
        <h1 id="hero-title">Your pet has a twin still waiting for a home</h1>
        <p className="lead">
          Add a photo of your cat or dog. We find a rescue with similar colouring, and you can pay for
          one real thing it needs, from RM 8.
        </p>
        <div className="actions">
          <button type="button" className="btn btn-yellow" onClick={onAddPhoto}>
            <Camera size={20} aria-hidden="true" /> Add my pet&apos;s photo
          </button>
          <a className="btn btn-line" href="#twin">
            Try a sample pet
          </a>
        </div>
        <p className="fine">Your photo stays on your device. Nothing is uploaded.</p>
      </div>
      <HeroField />
    </section>
  );
}
