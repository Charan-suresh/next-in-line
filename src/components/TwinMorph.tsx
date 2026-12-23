import { useEffect, useRef, useState } from 'react';
import { DotField, drawCover, loadImage, type DotState } from '../lib/dotField';

const N = 96; // the same 96 × 96 the photo analysis reads

function readPixels(img: HTMLImageElement) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = N;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, N, N);
  drawCover(ctx, img, 0, 0, N, N);
  return ctx.getImageData(0, 0, N, N).data;
}

/** Cell indexes ordered from darkest to lightest. */
function byLightness(px: Uint8ClampedArray) {
  const lum = (c: number) => 0.2126 * px[c * 4] + 0.7152 * px[c * 4 + 1] + 0.0722 * px[c * 4 + 2];
  return Array.from({ length: N * N }, (_, c) => c).sort((a, b) => lum(a) - lum(b));
}

/**
 * Moves every pixel of the first photo to a spot of equal lightness rank in the
 * second, so the twin is first drawn entirely in your own pet's colours.
 */
function buildPair(from: Uint8ClampedArray, to: Uint8ClampedArray): [DotState, DotState] {
  const src = byLightness(from);
  const dst = byLightness(to);
  const count = N * N;
  const a: DotState = {
    xy: new Float32Array(count * 2),
    size: new Float32Array(count).fill(1.08 / N),
    rgb: new Uint8Array(count * 3),
  };
  const b: DotState = { xy: new Float32Array(count * 2), size: a.size, rgb: a.rgb };
  const place = (xy: Float32Array, i: number, cell: number) => {
    xy[i * 2] = ((cell % N) + 0.5) / N;
    xy[i * 2 + 1] = (Math.floor(cell / N) + 0.5) / N;
  };
  for (let i = 0; i < count; i++) {
    place(a.xy, i, src[i]);
    place(b.xy, i, dst[i]);
    for (let c = 0; c < 3; c++) a.rgb[i * 3 + c] = from[src[i] * 4 + c];
  }
  return [a, b];
}

interface TwinMorphProps {
  fromUrl: string;
  fromName: string;
  toUrl: string;
  toName: string;
}

export function TwinMorph({ fromUrl, fromName, toUrl, toName }: TwinMorphProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fieldRef = useRef<DotField | null>(null);
  const [t, setT] = useState(0);

  useEffect(() => {
    const field = new DotField(canvasRef.current!, false);
    fieldRef.current = field;
    return () => field.destroy();
  }, []);

  useEffect(() => {
    let live = true;
    let timer = 0;
    let io: IntersectionObserver | null = null;
    setT(0);
    Promise.all([loadImage(fromUrl), loadImage(toUrl)])
      .then(([a, b]) => {
        const field = fieldRef.current;
        if (!live || !field) return;
        field.setPair(...buildPair(readPixels(a), readPixels(b)), 0);
        io = new IntersectionObserver(
          ([entry]) => {
            if (!entry.isIntersecting) return;
            io?.disconnect();
            timer = window.setTimeout(() => field.play(3400, setT), 600);
          },
          { threshold: 0.45 },
        );
        io.observe(stageRef.current!);
      })
      .catch(() => live && setT(1));
    return () => {
      live = false;
      window.clearTimeout(timer);
      io?.disconnect();
      fieldRef.current?.scrub(0);
    };
  }, [fromUrl, toUrl]);

  return (
    <div className="morph">
      <div className="morph-stage" ref={stageRef}>
        <canvas ref={canvasRef} aria-hidden="true" />
        <img
          src={fromUrl}
          alt={fromName}
          style={{ opacity: Math.max(0, 1 - t / 0.05) }}
          aria-hidden={t > 0.5}
        />
        <img
          src={toUrl}
          alt={`${toName}, the matched rescue`}
          style={{ opacity: Math.max(0, (t - 0.93) / 0.07) }}
          aria-hidden={t <= 0.5}
        />
      </div>
      <div className="morph-control">
        <span>{fromName}</span>
        <input
          id="morph-slider"
          type="range"
          min={0}
          max={1}
          step={0.001}
          value={t}
          aria-label={`Move between ${fromName} and ${toName}`}
          aria-valuetext={`${Math.round(t * 100)}% ${toName}`}
          onChange={(e) => {
            const v = Number(e.target.value);
            setT(v);
            fieldRef.current?.scrub(v);
          }}
        />
        <span>{toName}</span>
      </div>
    </div>
  );
}
