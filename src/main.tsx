import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { BountyWidget, EmbedWidget } from './components/Embed';
import { FamilyPage } from './components/FamilyPage';
import { NextWidget } from './components/NextInLine';
import { OwnWidget, PetPage } from './components/PetPage';
import { TwinWidget } from './components/TwinWidget';
import { SHELTER_PETS } from './data/shelterPets';
import { readFamilyHash } from './lib/nextInLine';
import { familyHomeId } from './lib/share';
import './index.css';

const query = new URLSearchParams(window.location.search);
const embedId = query.get('embed');
if (embedId) document.documentElement.classList.add('is-embed');

/** A rescuer's own pet travels after `#pet=`, a part browsers never send to a server. */
const PET = '#pet=';
const code = window.location.hash.startsWith(PET) ? window.location.hash.slice(PET.length) : null;
const family = readFamilyHash(window.location.hash);
const home = SHELTER_PETS.find((p) => p.id === familyHomeId(window.location.pathname));
// Opening another pet's link in this tab changes only the hash, so load it afresh.
window.addEventListener('hashchange', () => {
  if (/^#(pet|home)=/.test(window.location.hash)) window.location.reload();
});

const view = embedId ? (
  embedId === 'twin' ? (
    <TwinWidget />
  ) : embedId === 'bounty' ? (
    <BountyWidget petId={query.get('pet') ?? ''} />
  ) : embedId === 'next' ? (
    <NextWidget homeId={query.get('home') ?? ''} />
  ) : code === null ? (
    <EmbedWidget petId={embedId} />
  ) : (
    <OwnWidget code={code} />
  )
) : family || home ? (
  <FamilyPage home={family ? undefined : home} link={family ?? undefined} />
) : code === null ? (
  <App />
) : (
  <PetPage code={code} />
);

createRoot(document.getElementById('root')!).render(<StrictMode>{view}</StrictMode>);
