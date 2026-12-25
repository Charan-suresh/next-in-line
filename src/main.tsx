import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { EmbedWidget } from './components/Embed';
import { OwnWidget, PetPage } from './components/PetPage';
import { TwinWidget } from './components/TwinWidget';
import './index.css';

const embedId = new URLSearchParams(window.location.search).get('embed');
if (embedId) document.documentElement.classList.add('is-embed');

/** A rescuer's own pet travels after `#pet=`, a part browsers never send to a server. */
const PET = '#pet=';
const code = window.location.hash.startsWith(PET) ? window.location.hash.slice(PET.length) : null;
// Opening another pet's link in this tab changes only the hash, so load it afresh.
window.addEventListener('hashchange', () => {
  if (window.location.hash.startsWith(PET)) window.location.reload();
});

const view = embedId ? (
  embedId === 'twin' ? (
    <TwinWidget />
  ) : code === null ? (
    <EmbedWidget petId={embedId} />
  ) : (
    <OwnWidget code={code} />
  )
) : code === null ? (
  <App />
) : (
  <PetPage code={code} />
);

createRoot(document.getElementById('root')!).render(<StrictMode>{view}</StrictMode>);
