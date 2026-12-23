import { useEffect, useRef, useState } from 'react';
import { DotField } from '../lib/dotField';
import {
  columnState,
  columnsFor,
  LONG_WAIT_PETS,
  portraitState,
  scatterState,
  TOTAL_PETS,
  type FieldView,
} from '../lib/petField';

const OPTIONS: { id: FieldView; label: string }[] = [
  { id: 'portrait', label: 'All together' },
  { id: 'wait', label: 'By wait' },
  { id: 'photos', label: 'By photos' },
  { id: 'rescuer', label: 'By rescuer' },
];

const fmt = (n: number) => n.toLocaleString('en-US');
const pct = (n: number) => `${Math.round(n * 100)}%`;

const CAPTIONS: Record<FieldView, string> = {
  portrait: `Each dot is one pet from PetFinder.my's adoption dataset, ${fmt(TOTAL_PETS)} in all. The ${fmt(LONG_WAIT_PETS)} that draw the dog were still listed after 100 days.`,
  wait: 'Days from listing to adoption. More pets ended up in the last column than in any other.',
  photos:
    'Share still listed after 100 days, by photos on the listing. Pets with no photos waited longest, though photos alone may not be the cause.',
  rescuer:
    'Share still listed after 100 days, by how many pets the same person listed. Small rescuers carry the longest waits.',
};

export function HeroField() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fieldRef = useRef<DotField | null>(null);
  const [view, setView] = useState<FieldView>('portrait');

  useEffect(() => {
    const field = new DotField(canvasRef.current!, true);
    fieldRef.current = field;
    let live = true;
    portraitState()
      .then((state) => {
        if (!live) return;
        field.setPair(scatterState(state), state, 0);
        field.play(2600);
      })
      .catch(() => live && setView('wait'));
    return () => {
      live = false;
      field.destroy();
    };
  }, []);

  function choose(next: FieldView) {
    setView(next);
    if (next === 'portrait') {
      void portraitState().then((s) => fieldRef.current?.morphTo(s, 1900));
    } else {
      fieldRef.current?.morphTo(columnState(next), 1900);
    }
  }

  const columns = view === 'portrait' ? [] : columnsFor(view);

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
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={
            view === 'portrait'
              ? 'A dog drawn from thousands of yellow dots on a field of smaller pink dots'
              : 'Dot columns; the values are in the labels'
          }
        />
        {columns.length > 0 && (
          <ul className="field-labels" key={view}>
            {columns.map((c) => (
              <li key={c.label} style={{ width: `${100 / columns.length}%` }}>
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
      <div className="seg seg-on-blue" role="group" aria-label="Rearrange the dots">
        {OPTIONS.map((o) => (
          <button key={o.id} type="button" aria-pressed={view === o.id} onClick={() => choose(o.id)}>
            {o.label}
          </button>
        ))}
      </div>
      <figcaption aria-live="polite">
        {CAPTIONS[view]}
        {view !== 'portrait' && (
          <span className="field-key">
            <i className="dot dot-yellow" /> still listed after 100 days
            <i className="dot dot-lilac" /> adopted sooner
          </span>
        )}
      </figcaption>
    </figure>
  );
}
