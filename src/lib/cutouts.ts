/** Background-free versions of the example portraits, and where each face sits (0..1 of the square photo). */
interface Cutout {
  /** Midpoint between the eyes, the distance between them, and the head's tilt in degrees. */
  face: { x: number; y: number; eyes: number; tilt: number };
  /** Left, top, right and bottom edges of the animal. */
  box: [number, number, number, number];
}

const CUTOUTS: Record<string, Cutout> = {
  milo: { face: { x: 0.5, y: 0.246, eyes: 0.113, tilt: 3 }, box: [0.254, 0.068, 0.75, 0.955] },
  mochi: { face: { x: 0.523, y: 0.412, eyes: 0.194, tilt: 17.4 }, box: [0.209, 0.068, 0.922, 1] },
  kopi: { face: { x: 0.492, y: 0.382, eyes: 0.176, tilt: 3 }, box: [0.191, 0.186, 1, 1] },
  tehtarik: { face: { x: 0.504, y: 0.28, eyes: 0.125, tilt: 6 }, box: [0.082, 0.154, 0.699, 0.984] },
  nori: { face: { x: 0.475, y: 0.295, eyes: 0.108, tilt: 5 }, box: [0.336, 0.125, 0.877, 1] },
  shadow: { face: { x: 0.592, y: 0.338, eyes: 0.121, tilt: 0 }, box: [0.043, 0.232, 0.908, 0.873] },
};

export type CutoutName = keyof typeof CUTOUTS & string;

/** `/pets/kopi.jpg` → `kopi`. */
export const cutoutName = (photoUrl = ''): string => /\/pets\/(\w+)\.jpg$/.exec(photoUrl)?.[1] ?? '';
export const cutoutUrl = (name: string) => `/pets/cut/${name}.avif`;
export const cutout = (name: string): Cutout | undefined => CUTOUTS[name];
