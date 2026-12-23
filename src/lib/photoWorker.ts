/// <reference types="vite/client" />
import * as ort from 'onnxruntime-web/wasm';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import head from '../data/photoHead.json';
import { encoderInput, headScore, type Pixels } from './photoInput';

export type WorkerReply =
  | { type: 'progress'; loaded: number }
  | { type: 'score'; id: number; score: number }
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

async function score(photo: Pixels): Promise<number> {
  session ??= download().then((model) => ort.InferenceSession.create(model));
  const encoder = await session;
  const input = new ort.Tensor('float32', encoderInput(photo), [1, 3, 224, 224]);
  const out = await encoder.run({ [encoder.inputNames[0]]: input });
  const tokens = out[encoder.outputNames[0]];
  return headScore(tokens.data as Float32Array, tokens.dims[2], head);
}

self.onmessage = async ({ data }: MessageEvent<{ id: number; photo: Pixels }>) => {
  try {
    post({ type: 'score', id: data.id, score: await score(data.photo) });
  } catch (e) {
    console.error(e);
    session = undefined; // let the next try download again
    post({ type: 'error', id: data.id });
  }
};
