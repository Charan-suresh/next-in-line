import { useState } from 'react';
import type { ShelterPet } from '../types';
import { photosOn, riskAtListing } from '../lib/scoring';

export function RescuerTool({ pets }: { pets: ShelterPet[] }) {
  const [petId, setPetId] = useState('');
  const [photos, setPhotos] = useState(7);
  const [longStory, setLongStory] = useState(true);
  // The rescuer's newest pet comes first, so it is the one shown until they pick.
  const pet = pets.find((p) => p.id === petId) ?? pets[0];

  const before = Math.round(riskAtListing(pet) * 100);
  const after = Math.round(
    riskAtListing(pet, { photoCount: photos, storyWordBoost: longStory }) * 100,
  );
  const fewer = before - after;

  return (
    <section className="band paper" id="listing" aria-labelledby="listing-title">
      <div className="tool">
        <div className="tool-controls">
          <h2 id="listing-title">See what a better listing could do</h2>
          <p>
            {pet.name}’s listing has {photosOn(pet)} {photosOn(pet) === 1 ? 'photo' : 'photos'}. Change it and see what our model expects for 100 pets like this one, based on
            PetFinder.my’s past listings.
          </p>
          <div className="thumbs" role="group" aria-label="Pet">
            {pets.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={p === pet}
                onClick={() => setPetId(p.id)}
              >
                <img src={p.photoUrl} alt="" width={40} height={40} />
                {p.name}
              </button>
            ))}
          </div>
          <label className="range" htmlFor="photo-count">
            <span>
              Photos on the listing <strong>{photos}</strong>
            </span>
            <input
              id="photo-count"
              type="range"
              min={0}
              max={15}
              value={photos}
              onChange={(e) => setPhotos(Number(e.target.value))}
            />
          </label>
          <label className="check" htmlFor="long-story">
            <input
              id="long-story"
              type="checkbox"
              checked={longStory}
              onChange={(e) => setLongStory(e.target.checked)}
            />
            Write a longer story, about three times the length
          </label>
        </div>

        <figure className="hundred">
          <div className="hundred-grid" aria-hidden="true">
            {Array.from({ length: 100 }, (_, i) => (
              <i key={i} className={i < after ? 'wait' : i < before ? 'gain' : ''} />
            ))}
          </div>
          <p className="hundred-key">
            <span><i className="dot dot-marigold" /> still waiting</span>
            <span><i className="dot dot-home" /> home sooner</span>
            {fewer > 0 && <span><i className="dot dot-gain" /> extra with your changes</span>}
          </p>
          <figcaption>
            <strong aria-live="polite">{after} in 100 still waiting after 100 days</strong>
            <span>
              {fewer > 0
                ? `${fewer} fewer than ${pet.name}’s listing today, which is at ${before}.`
                : fewer < 0
                  ? `${-fewer} more than ${pet.name}’s listing today, which is at ${before}.`
                  : `The same as ${pet.name}’s listing today.`}
            </span>
            <span className="fine">
              This is a pattern in past listings, not a promise. Pets with more photos may also have
              had more attentive rescuers.
            </span>
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
