/**
 * A tiny morphing point renderer shared by the homepage dot field (14,993 pets)
 * and the twin morph (96 × 96 pixels). WebGL when available, 2D canvas otherwise.
 * It only draws while something is moving, so an idle page costs no battery.
 */

export interface DotState {
  /** x, y pairs, 0..1 of the canvas width and height. */
  xy: Float32Array;
  /** Dot diameter as a fraction of canvas width. */
  size: Float32Array;
  /** r, g, b triples, 0..255. */
  rgb: Uint8Array;
}

const SPREAD = 0.45; // share of the timeline used to stagger departures
const ARC = 0.09;

const VERT = `
attribute vec2 aXY, bXY;
attribute float aS, bS, aR;
attribute vec3 aC, bC;
uniform float uT, uForce;
uniform vec2 uPx, uMouse;
varying vec3 vC;
void main() {
  float k = clamp((uT - aR * ${SPREAD}) / ${1 - SPREAD}, 0.0, 1.0);
  k = k * k * (3.0 - 2.0 * k);
  vec2 p = mix(aXY, bXY, k);
  float lift = sin(k * 3.14159265) * ${ARC};
  float ang = aR * 6.2831853;
  p += vec2(cos(ang), sin(ang)) * lift;
  vec2 px = p * uPx;
  vec2 away = px - uMouse;
  float reach = uPx.x * 0.13;
  float d = length(away);
  px += (d > 0.0 ? away / d : vec2(0.0)) * pow(max(0.0, 1.0 - d / reach), 2.0) * reach * 0.5 * uForce;
  vec2 clip = px / uPx * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  gl_PointSize = max(1.0, mix(aS, bS, k) * uPx.x);
  vC = mix(aC, bC, k);
}`;

const FRAG = `
precision mediump float;
varying vec3 vC;
uniform float uRound;
void main() {
  float a = 1.0;
  if (uRound > 0.5) {
    a = 1.0 - smoothstep(0.38, 0.5, length(gl_PointCoord - 0.5));
    if (a < 0.02) discard;
  }
  gl_FragColor = vec4(vC * a, a);
}`;

export const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function seededRandom(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class DotField {
  private gl: WebGLRenderingContext | null;
  private ctx: CanvasRenderingContext2D | null = null;
  private program: WebGLProgram | null = null;
  private from: DotState | null = null;
  private to: DotState | null = null;
  private rand = new Float32Array(0);
  private t = 1;
  private raf = 0;
  private anim: { start: number; ms: number; onTick?: (t: number) => void } | null = null;
  private mouse = { x: -9999, y: -9999, force: 0, goal: 0 };
  private observer: ResizeObserver;

  constructor(
    private canvas: HTMLCanvasElement,
    private round: boolean,
  ) {
    this.gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true });
    if (this.gl) this.compile();
    else this.ctx = canvas.getContext('2d');
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    canvas.addEventListener('webglcontextlost', this.onLost);
    canvas.addEventListener('webglcontextrestored', this.onRestored);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.observer.disconnect();
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored);
  }

  /** Jump straight to a pair of states, parked at progress `t`. */
  setPair(from: DotState, to: DotState, t: number) {
    this.anim = null;
    this.from = from;
    this.to = to;
    this.ensureRandom(from.size.length);
    this.t = t;
    this.upload();
    this.request();
  }

  /** Fly from wherever the dots are right now to a new state. */
  morphTo(next: DotState, ms: number) {
    this.setPair(this.from ? this.snapshot() : next, next, 0);
    this.play(ms);
  }

  play(ms: number, onTick?: (t: number) => void) {
    if (prefersReducedMotion()) {
      this.scrub(1);
      onTick?.(1);
      return;
    }
    this.t = 0;
    this.anim = { start: performance.now(), ms, onTick };
    this.request();
  }

  scrub(t: number) {
    this.anim = null;
    this.t = t;
    this.request();
  }

  pointer(x: number, y: number, active: boolean) {
    if (prefersReducedMotion()) return;
    if (active) {
      this.mouse.x = x;
      this.mouse.y = y;
    }
    this.mouse.goal = active ? 1 : 0;
    this.request();
  }

  private onLost = (e: Event) => e.preventDefault();
  private onRestored = () => {
    this.compile();
    this.upload();
    this.request();
  };

  private ensureRandom(n: number) {
    if (this.rand.length === n) return;
    const next = seededRandom(7);
    this.rand = Float32Array.from({ length: n }, next);
  }

  private progress(i: number) {
    const k = Math.min(1, Math.max(0, (this.t - this.rand[i] * SPREAD) / (1 - SPREAD)));
    return k * k * (3 - 2 * k);
  }

  private snapshot(): DotState {
    const a = this.from!;
    const b = this.to!;
    const n = a.size.length;
    const out: DotState = {
      xy: new Float32Array(n * 2),
      size: new Float32Array(n),
      rgb: new Uint8Array(n * 3),
    };
    for (let i = 0; i < n; i++) {
      const k = this.progress(i);
      const lift = Math.sin(k * Math.PI) * ARC;
      const ang = this.rand[i] * Math.PI * 2;
      out.xy[i * 2] = a.xy[i * 2] * (1 - k) + b.xy[i * 2] * k + Math.cos(ang) * lift;
      out.xy[i * 2 + 1] =
        a.xy[i * 2 + 1] * (1 - k) + b.xy[i * 2 + 1] * k + Math.sin(ang) * lift;
      out.size[i] = a.size[i] * (1 - k) + b.size[i] * k;
      for (let c = 0; c < 3; c++) {
        out.rgb[i * 3 + c] = a.rgb[i * 3 + c] * (1 - k) + b.rgb[i * 3 + c] * k;
      }
    }
    return out;
  }

  private compile() {
    const gl = this.gl!;
    const shader = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, shader(gl.VERTEX_SHADER, VERT));
    gl.attachShader(p, shader(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(p);
    gl.useProgram(p);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.program = p;
  }

  private upload() {
    const { gl, program: p, from: a, to: b } = this;
    if (!gl || !p || !a || !b) return;
    const attr = (name: string, data: ArrayBufferView, n: number, bytes = false) => {
      const loc = gl.getAttribLocation(p, name);
      const key = `__${name}` as const;
      const store = p as unknown as Record<string, WebGLBuffer>;
      store[key] ??= gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, store[key]);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, n, bytes ? gl.UNSIGNED_BYTE : gl.FLOAT, bytes, 0, 0);
    };
    attr('aXY', a.xy, 2);
    attr('bXY', b.xy, 2);
    attr('aS', a.size, 1);
    attr('bS', b.size, 1);
    attr('aR', this.rand, 1);
    attr('aC', a.rgb, 3, true);
    attr('bC', b.rgb, 3, true);
  }

  private resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(this.canvas.clientWidth * dpr);
    const h = Math.round(this.canvas.clientHeight * dpr);
    if (!w || !h) return;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.draw();
  }

  private request() {
    if (!this.raf) this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (now: number) => {
    this.raf = 0;
    let busy = false;
    if (this.anim) {
      const { start, ms, onTick } = this.anim;
      this.t = Math.min(1, Math.max(0, (now - start) / ms));
      if (this.t >= 1) this.anim = null;
      else busy = true;
      onTick?.(this.t);
    }
    const m = this.mouse;
    if (Math.abs(m.goal - m.force) > 0.004) {
      m.force += (m.goal - m.force) * 0.12;
      busy = true;
    } else {
      m.force = m.goal;
    }
    this.draw();
    if (busy) this.request();
  };

  private draw() {
    const { gl, program: p, canvas, from, to } = this;
    if (!from || !to || !canvas.width) return;
    const n = from.size.length;
    if (gl && p) {
      const u = (name: string) => gl.getUniformLocation(p, name);
      const dpr = canvas.width / Math.max(1, canvas.clientWidth);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(u('uT'), this.t);
      gl.uniform1f(u('uForce'), this.mouse.force);
      gl.uniform1f(u('uRound'), this.round ? 1 : 0);
      gl.uniform2f(u('uPx'), canvas.width, canvas.height);
      gl.uniform2f(u('uMouse'), this.mouse.x * dpr, this.mouse.y * dpr);
      gl.drawArrays(gl.POINTS, 0, n);
      return;
    }
    const ctx = this.ctx;
    if (!ctx) return;
    const s = this.snapshot();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < n; i++) {
      const d = s.size[i] * canvas.width;
      const x = s.xy[i * 2] * canvas.width;
      const y = s.xy[i * 2 + 1] * canvas.height;
      ctx.fillStyle = `rgb(${s.rgb[i * 3]},${s.rgb[i * 3 + 1]},${s.rgb[i * 3 + 2]})`;
      if (this.round) {
        ctx.beginPath();
        ctx.arc(x, y, d / 2, 0, 7);
        ctx.fill();
      } else {
        ctx.fillRect(x - d / 2, y - d / 2, d, d);
      }
    }
  }
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load ${src}`));
    img.src = src;
  });
}

/** Draws an image into a canvas area the way CSS `object-fit: cover` does. */
export function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const sw = w / scale;
  const sh = h / scale;
  ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
}
