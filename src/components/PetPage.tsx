import { useEffect, useMemo, useRef, useState } from 'react';
import { PawPrint } from 'lucide-react';
import { type AnalyzedPetPhoto, analyzeUploadedFile } from '../lib/imageBrowser';
import { unpackLink } from '../lib/listing';
import { buildPet } from '../lib/petPhoto';
import { useGifts, useMonthly } from '../lib/saved';
import type { ShelterPet } from '../types';
import { CarePack } from './CarePack';
import { WidgetCard } from './Embed';
import { SharePage } from './ShareButton';
import { ageText } from './TwinStudio';

/** The pet inside a link: undefined while it opens, null when the link is broken. */
export function useLinkedPet(code: string) {
  const [pet, setPet] = useState<ShelterPet | null>();
  useEffect(() => {
    let gone = false;
    const found = unpackLink(code);
    const built = found ? buildPet(found.listing, found.photoUrl) : Promise.resolve(null);
    built.catch(() => null).then((p) => {
      if (!gone) setPet(p);
    });
    return () => {
      gone = true;
    };
  }, [code]);
  return pet;
}

/** What `/?embed=own#pet=…` renders inside another site's iframe. */
export function OwnWidget({ code }: { code: string }) {
  const pet = useLinkedPet(code);
  if (pet === undefined) return null;
  return pet ? (
    <WidgetCard pet={pet} href={`/#pet=${code}`} />
  ) : (
    <p className="widget-missing">This pet’s card is broken.</p>
  );
}

/** The page a rescuer shares: `/#pet=…`, with everything it shows inside the link. */
export function PetPage({ code }: { code: string }) {
  const pet = useLinkedPet(code);
  const gifts = useGifts();
  const monthly = useMonthly();
  const [photo, setPhoto] = useState<AnalyzedPetPhoto | null>(null);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const match = useMemo(() => (pet ? { pet, score: 0 } : null), [pet]);

  useEffect(() => {
    if (pet) document.title = `Help ${pet.name} | Next in Line`;
  }, [pet]);

  const health = pet && [
    pet.vaccinated && 'vaccinated',
    pet.dewormed && 'dewormed',
    pet.sterilized && 'sterilised',
    pet.healthStatus === 'minor_injury' && 'healing from an injury',
    pet.healthStatus === 'special_needs' && 'needs ongoing care',
  ].filter(Boolean).join(', ');

  return (
    <>
      <header className="top">
        <a className="wordmark" href="/">
          <PawPrint size={24} aria-hidden="true" /> Next in Line
        </a>
      </header>
      <main>
        {pet === null && (
          <section className="band sky own-missing">
            <h1>This link is incomplete</h1>
            <p>Part of it may have been cut off when it was sent. Ask the rescuer to send it again.</p>
            <a className="btn btn-blue" href="/">Meet other pets</a>
          </section>
        )}
        {pet && match && (
          <>
            <section className="band sky" aria-labelledby="own-title">
              <div className="own">
                <img src={pet.photoUrl} alt={pet.name} />
                <div className="own-text">
                  <h1 id="own-title">
                    {pet.daysWaiting > 0
                      ? `${pet.name} has waited ${pet.daysWaiting} ${pet.daysWaiting === 1 ? 'day' : 'days'} for a home`
                      : `${pet.name} is looking for a home`}
                  </h1>
                  <p className="lead">{pet.story}</p>
                  <p>
                    {pet.breed}, {pet.gender}, {ageText(pet.ageMonths)}, {pet.state}.
                    {health && ` ${health[0].toUpperCase()}${health.slice(1)}.`}
                  </p>
                  <div className="actions">
                  <a className="btn btn-main" href="#help" onClick={(e) => {
                    // The address holds the pet, so scroll without changing it.
                    e.preventDefault();
                    document.getElementById('help')?.scrollIntoView();
                  }}>
                    Help {pet.name}
                  </a>
                  <SharePage name={pet.name} />
                  </div>
                  <p className="fine">
                    Written by {pet.shelterName}. Next in Line and PetFinder.my have not checked it.
                  </p>
                </div>
              </div>
            </section>
            <input
              ref={fileRef}
              id="giver-photo"
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setError('');
                analyzeUploadedFile(file, 'dog').then(setPhoto, (err: Error) => setError(err.message));
              }}
            />
            <CarePack
              match={match}
              photo={photo}
              photoError={error}
              onAddPhoto={() => fileRef.current?.click()}
              funded={gifts.funded}
              onPaid={gifts.give}
              monthly={monthly}
              code={code}
            />
          </>
        )}
      </main>
    </>
  );
}
