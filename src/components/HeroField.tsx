import { type RefObject, useEffect, useRef, useState } from 'react';
import { DotField, prefersReducedMotion, type DotState } from '../lib/dotField';
import {
  columnState,
  columnsFor,
  LONG_WAIT_PETS,
  portraitState,
  scatterState,
  TOTAL_PETS,
} from '../lib/petField';

const VIEWS = ['wait', 'photos', 'rescuer'] as const;
const fmt = (n: number) => n.toLocaleString('en-US');
const pct = (n: number) => `${Math.round(n * 100)}%`;

const LABELS = [
  'A dog drawn from thousands of marigold dots on a field of smaller green dots',
  'Dots in columns by days from listing to adoption',
  'Dots in columns by number of photos on the listing',
  'Dots in columns by how many pets the same person listed',
];

/** How far the page has scrolled through the steps: 0 is the dog, 1 to 3 the charts. */
function storyProgress(steps: HTMLElement) {
  const vh = window.innerHeight;
  // Phones pin the dots above the text, so a headline has arrived sooner.
  const arrived = window.innerWidth <= 860 ? 0.72 : 0.5;
  return [...steps.children].reduce((sum, step) => {
    const { top } = step.firstElementChild!.getBoundingClientRect();
    return sum + Math.min(1, Math.max(0, (vh - top) / (vh * (1 - arrived))));
  }, 0);
}

export function HeroField({ stepsRef }: { stepsRef: RefObject<HTMLDivElement | null> }) {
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
    let leg = -1; // which pair of states is loaded; -1 is the opening scatter
    let states: DotState[] = [];

    const follow = () => {
      raf = 0;
      if (!states.length || !stepsRef.current?.offsetParent) return; // still loading, or on another page
      const p = storyProgress(stepsRef.current);
      if (p === 0 && leg === -1) return; // leave the opening animation alone
      const next = Math.min(VIEWS.length - 1, Math.floor(p));
      let t = p - next;
      if (still) t = Math.round(t);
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

    portraitState()
      .catch(() => columnState('wait')) // no dog, but the charts still work
      .then((portrait) => {
        if (!live) return;
        states = [portrait, ...VIEWS.map(columnState)];
        field.setPair(scatterState(portrait), portrait, 0);
        field.play(2600);
        follow();
      });
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    const shown = new ResizeObserver(queue); // coming back from another page
    shown.observe(stepsRef.current!);
    return () => {
      live = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
      shown.disconnect();
      field.destroy();
    };
  }, [stepsRef]);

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
          <ul className={`field-labels ${view === 'wait' ? '' : 'of-waiting'}`} key={view}>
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
      <figcaption>
        {settled === 0 ? (
          `Each dot is one pet from PetFinder.my’s adoption dataset, ${fmt(TOTAL_PETS)} in all. The ${fmt(LONG_WAIT_PETS)} that draw the dog were still listed after 100 days.`
        ) : (
          <span className="field-key">
            <i className="dot dot-marigold" /> still listed after 100 days
            <i className="dot dot-home" /> adopted sooner
          </span>
        )}
      </figcaption>
    </figure>
  );
}
