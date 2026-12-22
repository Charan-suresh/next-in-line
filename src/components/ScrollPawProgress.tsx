import { PawPrint } from 'lucide-react';

/** Decorative scroll progress: a little paw walks across the top of the page. */
export function ScrollPawProgress() {
  return (
    <div className="scroll-progress" aria-hidden="true">
      <div className="scroll-progress-fill" />
      <span className="scroll-progress-paw">
        <PawPrint size={14} />
      </span>
    </div>
  );
}
