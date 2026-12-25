/// <reference types="vite/client" />
import * as ort from 'onnxruntime-web/wasm';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import head from '../data/photoHead.json';
import faults from '../data/photoFaults.json';
import twin from '../data/twinModel.json';
import wait from '../data/photoWait.json';
import { encoderInput, findFault, linear, photoFeatures, type Pixels, squarePixels } from './photoInput';
import { middlePalette, type PetLook, readLook } from './twinModel';

export interface PhotoReading {
  /** Predicted appeal, roughly 1 to 100. */
  score: number;
  /** Set when the photo looks spoiled: blurry, dark and so on. */
  fault: string | null;
  /** For finding a twin and for the wait forecast. */
  look: PetLook;
}

export type WorkerReply =
  | { type: 'progress'; loaded: number }
  | ({ type: 'reading'; id: number } & PhotoReading)
  | { type: 'error'; id: number };

const MODEL_URL = `${import.meta.env.BASE_URL}models/dinov2-small-q8.onnx`;
const CACHE = 'pawtwin-photo-model-1';
const post = (reply: WorkerReply) => self.postMessage(reply);

ort.env.wasm.wasmPaths = { wasm: wasmUrl };
ort.env.wasm.numThreads = 1; // more threads need headers most static hosts can't set

async function download(): Promise<Uint8Array> {
  // Private browsing can refuse storage; the model is then fetched again next visit.
  const cache = await self.caches?.open(CACHE).catch(() => undefined);
  const saved = await cache?.match(MODEL_URL);
  if (saved) return new Uint8Array(await saved.arrayBuffer());

  const res = await fetch(MODEL_URL);
  // Static hosts often answer a missing file with the home page.
  if (!res.ok || !res.body || res.headers.get('content-type')?.includes('text/html')) {
    throw new Error('The photo model is missing.');
  }
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let loaded = 0;
  const reader = res.body.getReader();
  for (let r = await reader.read(); !r.done; r = await reader.read()) {
    parts.push(r.value);
    loaded += r.value.length;
    post({ type: 'progress', loaded });
  }
  const file = new Blob(parts);
  await cache?.put(MODEL_URL, new Response(file)).catch(() => undefined);
  return new Uint8Array(await file.arrayBuffer());
}

let session: Promise<ort.InferenceSession> | undefined;

async function read(photo: Pixels): Promise<PhotoReading> {
  session ??= download().then((model) => ort.InferenceSession.create(model));
  const encoder = await session;
  const rgb = squarePixels(photo);
  const input = new ort.Tensor('float32', encoderInput(rgb), [1, 3, 224, 224]);
  const out = await encoder.run({ [encoder.inputNames[0]]: input });
  const tokens = out[encoder.outputNames[0]];
  const x = photoFeatures(tokens.data as Float32Array, tokens.dims[2]);
  return {
    score: linear(x, head.weights, head.bias),
    fault: findFault(x, faults),
    look: { ...readLook(x, middlePalette(rgb), twin), wait: linear(x, wait.weights, wait.bias) },
  };
}

self.onmessage = async ({ data }: MessageEvent<{ id: number; photo: Pixels }>) => {
  try {
    post({ type: 'reading', id: data.id, ...(await read(data.photo)) });
  } catch (e) {
    console.error(e);
    session = undefined; // let the next try download again
    post({ type: 'error', id: data.id });
  }
};
