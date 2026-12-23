import { useState } from 'react';
import { SHELTER_PETS } from '../data/shelterPets';
import { riskAtListing } from '../lib/scoring';

export function RescuerTool() {
  const [petId, setPetId] = useState('my-dog-001');
  const [photos, setPhotos] = useState(7);
  const [longStory, setLongStory] = useState(true);
  const pet = SHELTER_PETS.find((p) => p.id === petId)!;

  const before = Math.round(riskAtListing(pet) * 100);
  const after = Math.round(
    riskAtListing(pet, { photoCount: photos, storyWordBoost: longStory }) * 100,
  );
  const fewer = before - after;

  return (
    <section className="band white" id="rescuers" aria-labelledby="rescuers-title">
      <div className="tool">
        <div className="tool-controls">
          <h2 id="rescuers-title">For rescuers: test a listing before you post it</h2>
          <p>
            Change the listing and see what our model expects for 100 pets like this one, based on
            PetFinder.my’s past listings.
          </p>
          <div className="thumbs" role="group" aria-label="Pet">
            {SHELTER_PETS.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={p.id === petId}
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
