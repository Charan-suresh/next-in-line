import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { EmbedWidget } from './components/Embed';
import './index.css';

const embedId = new URLSearchParams(window.location.search).get('embed');
if (embedId) document.documentElement.classList.add('is-embed');

createRoot(document.getElementById('root')!).render(
  <StrictMode>{embedId ? <EmbedWidget petId={embedId} /> : <App />}</StrictMode>,
);
