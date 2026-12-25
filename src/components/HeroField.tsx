import { type RefObject, useEffect, useRef, useState } from 'react';
import { DotField, prefersReducedMotion, type DotState } from '../lib/dotField';
import {
  columnState,
  columnsFor,
  LONG_WAIT_PETS,
  scatterState,
  splitState,
  TOTAL_PETS,
} from '../lib/petField';

const VIEWS = ['wait', 'photos', 'rescuer'] as const;
const fmt = (n: number) => n.toLocaleString('en-US');
const pct = (n: number) => `${Math.round(n * 100)}%`;
/** Matches the stylesheet: below this, the picture is pinned above the text. */
const STACKED = 1000;

const LABELS = [
  'One face made of two pets: one who went home on the left, the next in line in blue dots on the right',
  'Dots in columns by days from listing to adoption',
  'Dots in columns by number of photos on the listing',
  'Dots in columns by how many pets the same person listed',
];

/** How far the page has scrolled through the steps: 0 is the face, 1 to 3 the charts. */
function storyProgress(steps: HTMLElement) {
  const vh = window.innerHeight;
  // Phones pin the dots above the text, so a headline has arrived sooner.
  const arrived = window.innerWidth <= STACKED ? 0.72 : 0.5;
  return [...steps.children].reduce((sum, step) => {
    const { top } = step.firstElementChild!.getBoundingClientRect();
    return sum + Math.min(1, Math.max(0, (vh - top) / (vh * (1 - arrived))));
  }, 0);
}

interface HeroFieldProps {
  stepsRef: RefObject<HTMLDivElement | null>;
  /** Pairs of cut-outs to draw, one after the other. */
  pairs: readonly (readonly [string, string])[];
}

export function HeroField({ stepsRef, pairs }: HeroFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fieldRef = useRef<DotField | null>(null);
  /** The chart the dots have settled into, or null while they fly. */
  const [settled, setSettled] = useState<number | null>(0);

  useEffect(() => {
    const field = new DotField(canvasRef.current!, true);
    fieldRef.current = field;
    const still = prefersReducedMotion();
    let live = true;
    let raf = 0;
    let turn = 0;
    let leg = -1; // which pair of states is loaded; -1 is the opening
    let states: DotState[] = [];
    let go = '';

    const follow = () => {
      raf = 0;
      if (!states.length || !stepsRef.current?.offsetParent) return; // still loading, or on another page
      const p = storyProgress(stepsRef.current);
      const next = Math.min(VIEWS.length - 1, Math.floor(p));
      let t = p - next;
      if (still) t = Math.round(t);
      // The join between pink and blue, here and in the header, slides aside to make room for the charts.
      const now = String(Math.min(1, next + t));
      if (now !== go) document.documentElement.style.setProperty('--go', (go = now));
      if (p === 0 && leg === -1) return; // leave the opening animation alone
      if (next !== leg) {
        field.setPair(states[next], states[next + 1], t);
        leg = next;
      } else {
        field.scrub(t);
      }
      setSettled(t < 0.04 ? next : t > 0.96 ? next + 1 : null);
    };
    const queue = () => {
      raf ||= requestAnimationFrame(follow);
    };

    Promise.all(pairs.map(([mine, twin]) => splitState(mine, twin)))
      .catch(() => [columnState('wait')]) // no face, but the charts still work
      .then((faces) => {
        if (!live) return;
        states = [faces[0], ...VIEWS.map(columnState)];
        field.setPair(scatterState(faces[0]), faces[0], 0);
        field.play(2400);
        follow();
        if (still || !faces[1]) return;
        turn = window.setTimeout(() => {
          if (leg > 0 || storyProgress(stepsRef.current!) > 0) return;
          field.setPair(states[0], faces[1], 0);
          field.play(2200);
          states[0] = faces[1];
          leg = -1;
        }, 5600);
      });
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    const shown = new ResizeObserver(queue); // coming back from another page
    shown.observe(stepsRef.current!);
    return () => {
      live = false;
      window.clearTimeout(turn);
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
      shown.disconnect();
      field.destroy();
    };
  }, [stepsRef, pairs]);

  const view = settled ? VIEWS[settled - 1] : null;

  return (
    <figure className="field">
      <div
        className="field-stage"
        onPointerMove={(e) => {
          if (e.pointerType === 'touch') return;
          const r = e.currentTarget.getBoundingClientRect();
          fieldRef.current?.pointer(e.clientX - r.left, e.clientY - r.top, true);
        }}
        onPointerLeave={() => fieldRef.current?.pointer(0, 0, false)}
      >
        <canvas ref={canvasRef} role="img" aria-label={LABELS[settled ?? 0]} />
        {view && (
          <ul className="field-labels" key={view}>
            {columnsFor(view).map((c, _, all) => (
              <li key={c.label} style={{ width: `${100 / all.length}%` }}>
                <strong style={{ bottom: `${(1 - c.top) * 100}%` }}>
                  {pct(view === 'wait' ? c.shareOfAll : c.longShare)}
                </strong>
                <span>
                  {c.label}
                  <small>{fmt(c.count)}</small>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <figcaption className={settled === 0 ? '' : 'is-key'}>
        {settled === 0 ? (
          `Each of the ${fmt(TOTAL_PETS)} dots is a pet once listed on PetFinder.my. The ${fmt(LONG_WAIT_PETS)} blue ones were still there after 100 days.`
        ) : (
          <>
            <span><i className="dot dot-wait" />Still listed after 100 days</span>
            <span><i className="dot dot-home" />Adopted sooner</span>
          </>
        )}
      </figcaption>
    </figure>
  );
}
