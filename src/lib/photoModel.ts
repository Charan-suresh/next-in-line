import model from '../data/photoModel.json';
import { loadImage } from './dotField';
import type { PhotoReading, WorkerReply } from './photoWorker';

export const PHOTO_MODEL = model;

/** 0, 1 or 2: the lower, middle or upper third of photos the model was tested on. */
export const scoreThird = (score: number) => model.cuts.filter((c) => score >= c).length;

interface Job {
  resolve: (reading: PhotoReading) => void;
  reject: (e: Error) => void;
}
const jobs = new Map<number, Job>();
const listeners = new Set<(loaded: number) => void>();
let worker: Worker | undefined;
let nextId = 0;
let ready = false;

/** True once a photo has been read, so the next one needs no download. */
export const photoModelReady = () => ready;

function failAll() {
  for (const job of jobs.values()) job.reject(new Error('The photo model stopped.'));
  jobs.clear();
  worker?.terminate();
  worker = undefined;
}

function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./photoWorker.ts', import.meta.url), { type: 'module' });
  worker.onerror = failAll;
  worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
    if (data.type === 'progress') {
      for (const tell of listeners) tell(data.loaded);
      return;
    }
    const job = jobs.get(data.id);
    jobs.delete(data.id);
    if (data.type === 'reading') {
      ready = true;
      job?.resolve({ score: data.score, fault: data.fault, look: data.look });
    } else job?.reject(new Error('The photo model could not run.'));
  };
  return worker;
}

/** Bytes of the model downloaded so far. Returns the unsubscribe. */
export function onModelProgress(tell: (loaded: number) => void) {
  listeners.add(tell);
  return () => {
    listeners.delete(tell);
  };
}

/** What to tell people about each fault the detector knows. */
export const FAULT_TEXT: Record<string, { name: string; advice: string }> = {
  blurry: { name: 'Looks blurry', advice: 'Tap your pet’s eyes to focus, then hold still.' },
  dark: { name: 'Looks too dark', advice: 'Move next to a window or step outside.' },
  'washed out': { name: 'Looks washed out', advice: 'Turn away from the strong light.' },
  'cut off': { name: 'Looks cut off', advice: 'Step back until the whole face is in the frame.' },
  sideways: { name: 'Looks sideways', advice: 'Rotate it upright before you post it.' },
};

let last: { url: string; reading: Promise<PhotoReading> } | undefined;

/** Reads one photo. It never leaves the browser. Asking again about the same photo is free. */
export function readPhoto(url: string): Promise<PhotoReading> {
  if (last?.url === url) return last.reading;
  const reading = send(url);
  last = { url, reading };
  reading.catch(() => {
    if (last?.reading === reading) last = undefined; // so "Try again" does
  });
  return reading;
}

async function send(url: string): Promise<PhotoReading> {
  const img = await loadImage(url);
  // Phone photos can be 50 megapixels; the model only sees 224 x 224.
  const shrink = Math.min(1, 1024 / Math.min(img.naturalWidth, img.naturalHeight));
  const width = Math.round(img.naturalWidth * shrink);
  const height = Math.round(img.naturalHeight * shrink);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable in this browser.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);
  const { data } = ctx.getImageData(0, 0, width, height);
  const id = nextId++;
  return new Promise((resolve, reject) => {
    jobs.set(id, { resolve, reject });
    getWorker().postMessage({ id, photo: { data, width, height } }, [data.buffer]);
  });
}
