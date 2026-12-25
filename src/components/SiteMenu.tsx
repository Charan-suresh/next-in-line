import { useEffect, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';

/** The section links: a row on wide screens, a drop-down on narrow ones. */
export function SiteMenu({ links, here }: { links: readonly (readonly [string, string])[]; here: string }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      const at = e.target as Node;
      if (!navRef.current?.contains(at) && !buttonRef.current?.contains(at)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  return (
    <>
      <nav id="site-menu" ref={navRef} className={open ? 'is-open' : ''} aria-label="Sections">
        {links.map(([id, label]) => (
          <a key={id} href={`#${id}`} aria-current={here === id ? 'true' : undefined} onClick={() => setOpen(false)}>
            {label}
          </a>
        ))}
      </nav>
      <button
        ref={buttonRef}
        type="button"
        className="menu-button"
        aria-label={open ? 'Close menu' : 'Open menu'}
        aria-expanded={open}
        aria-controls="site-menu"
        onClick={() => setOpen(!open)}
      >
        {open ? <X size={24} aria-hidden="true" /> : <Menu size={24} aria-hidden="true" />}
      </button>
    </>
  );
}
