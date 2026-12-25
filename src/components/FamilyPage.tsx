import { useEffect, useMemo, useRef, useState } from 'react';
import { Heart, House, PawPrint } from 'lucide-react';
import { SHELTER_PETS } from '../data/shelterPets';
import { type AnalyzedPetPhoto, analyzeUploadedFile, petPhoto } from '../lib/imageBrowser';
import { type FamilyLink, nextInLine } from '../lib/nextInLine';
import { useGifts, useMonthly } from '../lib/saved';
import { homePath, nextMessage } from '../lib/share';
import type { ShelterPet } from '../types';
import { CarePack } from './CarePack';
import { useLinkedPet } from './PetPage';
import { WhatsApp } from './ShareButton';

interface FamilyPageProps {
  /** One of the example pets, from `/home/<pet id>/`. */
  home?: ShelterPet;
  /** A rescuer's own pets, from `/#home=…`. */
  link?: FamilyLink;
}

/** What a family opens after adopting: their pet is home, and this is who's next. */
export function FamilyPage({ home, link }: FamilyPageProps) {
  const linked = useLinkedPet(link?.code ?? '');
  const example = useMemo(() => {
    if (home) return nextInLine(home, SHELTER_PETS);
    const pet = SHELTER_PETS.find((p) => p.id === link?.nextId);
    return pet ? { pet, sameRescuer: false } : null;
  }, [home, link]);
  const pet = link?.code ? linked : (example?.pet ?? null);
  const same = link?.code ? true : Boolean(example?.sameRescuer);
  const name = home?.name ?? link?.homeName ?? '';

  const gifts = useGifts();
  const monthly = useMonthly();
  const [photo, setPhoto] = useState<AnalyzedPetPhoto | null>(() => (home ? petPhoto(home) : null));
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const match = useMemo(() => (pet ? { pet, score: 0 } : null), [pet]);

  useEffect(() => {
    document.title = `${name} is home | Next in Line`;
  }, [name]);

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
            <section className="family" aria-labelledby="family-title">
              <h1 id="family-title">
                <span>{name} is home. </span>
                <span>{pet.name} is next.</span>
              </h1>
              <div className="family-face">
                {home ? <img src={home.photoUrl} alt={name} /> : <span><House aria-hidden="true" /></span>}
                <span className="is-waiting"><img src={pet.photoUrl} alt={pet.name} /></span>
              </div>
              <div className="family-home">
                <p className="lead">Thank you for giving {name} a home.</p>
                <p>
                  {same
                    ? `${pet.shelterName} looked after ${name} until you came. ${pet.name} is still there.`
                    : `${pet.name} is with another rescuer, ${pet.shelterName}, and still needs what ${name} has now.`}
                </p>
              </div>
              <div className="family-next">
                <p className="lead">
                  {pet.daysWaiting > 0
                    ? `${pet.name} has waited ${pet.daysWaiting} ${pet.daysWaiting === 1 ? 'day' : 'days'}.`
                    : `${pet.name} has just started waiting.`}
                </p>
                <p>{pet.story}</p>
                <div className="actions">
                  <button
                    type="button"
                    className="btn btn-main"
                    onClick={() => document.getElementById('help')?.scrollIntoView()}
                  >
                    <Heart size={18} aria-hidden="true" /> Help {pet.name}
                  </button>
                  {home && <WhatsApp message={nextMessage(name, pet)} path={homePath(home.id)} />}
                </div>
                <p className="fine">
                  {home
                    ? 'Not today? Sending this to a friend helps too. Both pets are examples.'
                    : link?.code
                      ? `Written by ${pet.shelterName}. Next in Line and PetFinder.my have not checked it.`
                      : `${pet.name} is an example pet.`}
                </p>
              </div>
            </section>
            <input
              ref={fileRef}
              id="family-photo"
              type="file"
              accept="image/*"
              aria-label={`A photo of ${name}`}
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setError('');
                analyzeUploadedFile(file, 'dog').then((p) => setPhoto({ ...p, label: name }), (err: Error) => setError(err.message));
              }}
            />
            <CarePack
              match={match}
              home={name}
              homePath={home && homePath(home.id)}
              photo={photo}
              photoError={error}
              onAddPhoto={() => fileRef.current?.click()}
              funded={gifts.funded}
              onPaid={gifts.give}
              monthly={monthly}
              code={link?.code}
            />
          </>
        )}
      </main>
    </>
  );
}
