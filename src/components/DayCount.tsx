import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../lib/dotField';

/** Counts up from day 1 the first time it scrolls into view. */
export function DayCount({ days }: { days: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(days);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    let raf = 0;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        const start = performance.now();
        const tick = (now: number) => {
          const t = Math.min(1, Math.max(0, (now - start) / 1800));
          setShown(Math.max(1, Math.round(days * (1 - (1 - t) ** 3))));
          if (t < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      },
      { threshold: 0.4 },
    );
    io.observe(ref.current!);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [days]);

  return (
    <span ref={ref}>
      <span aria-hidden="true">{shown}</span>
      <span className="sr-only">{days}</span>
    </span>
  );
}
