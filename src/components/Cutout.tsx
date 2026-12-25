import { cutout, cutoutName, cutoutUrl } from '../lib/cutouts';

/** One of the example pets without its background, cropped to the animal itself. */
export function Cutout({ photoUrl, alt = '' }: { photoUrl?: string; alt?: string }) {
  const name = cutoutName(photoUrl);
  const found = cutout(name);
  if (!found) return null;
  const [left, top, right, bottom] = found.box;
  const w = right - left;
  const h = bottom - top;
  return (
    <span className={`cutout cutout-${name}`} style={{ aspectRatio: `${w} / ${h}` }}>
      <img
        src={cutoutUrl(name)}
        alt={alt}
        width={512}
        height={512}
        style={{ width: `${100 / w}%`, height: `${100 / h}%`, left: `${(-100 * left) / w}%`, top: `${(-100 * top) / h}%` }}
      />
    </span>
  );
}
