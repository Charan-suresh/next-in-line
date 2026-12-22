import { useEffect, useState } from 'react';

interface PawStamp {
  id: number;
  x: number;
  y: number;
  rotate: number;
}

/**
 * Renders a subtle, fleeting paw-print micro-stamp when users click interactive
 * buttons or pet cards. Automatically disabled under prefers-reduced-motion.
 */
export function PawStampLayer() {
  const [stamps, setStamps] = useState<PawStamp[]>([]);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reduced.matches) return;

    let nextId = 1;
    function handleClick(e: MouseEvent) {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('button, a, .module-row, .arena-card')) return;

      const id = nextId++;
      const rotate = Math.round((Math.random() - 0.5) * 32);
      setStamps((prev) => [...prev.slice(-4), { id, x: e.clientX, y: e.clientY, rotate }]);

      window.setTimeout(() => {
        setStamps((prev) => prev.filter((s) => s.id !== id));
      }, 620);
    }

    window.addEventListener('click', handleClick);
    return () => window.removeEventListener('click', handleClick);
  }, []);

  if (stamps.length === 0) return null;

  return (
    <div className="paw-stamp-layer" aria-hidden="true">
      {stamps.map((s) => (
        <svg
          key={s.id}
          className="paw-stamp"
          width="22"
          height="22"
          viewBox="0 0 24 24"
          style={{
            left: s.x,
            top: s.y,
            ['--paw-rot' as string]: `${s.rotate}deg`,
          }}
        >
          <circle cx="7" cy="9" r="2.2" fill="currentColor" />
          <circle cx="12" cy="6.8" r="2.3" fill="currentColor" />
          <circle cx="17" cy="9" r="2.2" fill="currentColor" />
          <path
            d="M12 11.4c-3.1 0-5.4 2.2-5.4 4.6 0 1.7 1.3 2.7 3 2.7 1 0 1.8-.4 2.4-.4s1.4.4 2.4.4c1.7 0 3-1 3-2.7 0-2.4-2.3-4.6-5.4-4.6z"
            fill="currentColor"
          />
        </svg>
      ))}
    </div>
  );
}
