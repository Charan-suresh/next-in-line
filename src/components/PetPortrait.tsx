import type { Species } from '../types';

interface PetPortraitProps {
  species: Species;
  coatColor: string;
  accentColor: string;
  name: string;
  photoUrl?: string;
  size?: number;
}

/**
 * Renders the local license-free portrait photo when available,
 * falling back to a self-contained stylized SVG portrait.
 */
export function PetPortrait({
  species,
  coatColor,
  accentColor,
  name,
  photoUrl,
  size = 128,
}: PetPortraitProps) {
  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt={`Portrait of ${name}, a rescue ${species}`}
        width={size}
        height={size}
        loading="lazy"
        style={{
          width: size,
          height: size,
          objectFit: 'cover',
          borderRadius: 14,
          display: 'block',
          flexShrink: 0,
          border: '1px solid var(--border)',
        }}
      />
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      role="img"
      aria-label={`Illustration of ${name}, a rescue ${species}`}
      style={{ borderRadius: 14, display: 'block', flexShrink: 0 }}
    >
      <defs>
        <linearGradient id={`bg-${name.replace(/\s+/g, '-')}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={accentColor} stopOpacity="0.22" />
          <stop offset="100%" stopColor="#fff7ed" stopOpacity="0.95" />
        </linearGradient>
      </defs>
      <rect width="120" height="120" fill={`url(#bg-${name.replace(/\s+/g, '-')})`} />
      <circle cx="60" cy="108" r="38" fill={coatColor} opacity="0.92" />
      <circle cx="60" cy="96" r="20" fill="#fff7ed" opacity="0.35" />

      {species === 'cat' ? (
        <>
          <polygon points="30,52 24,20 50,36" fill={coatColor} />
          <polygon points="90,52 96,20 70,36" fill={coatColor} />
          <polygon points="32,48 28,28 45,38" fill="#fda4af" opacity="0.65" />
          <polygon points="88,48 92,28 75,38" fill="#fda4af" opacity="0.65" />
        </>
      ) : (
        <>
          <ellipse cx="26" cy="58" rx="13" ry="24" transform="rotate(-14 26 58)" fill={coatColor} />
          <ellipse cx="94" cy="58" rx="13" ry="24" transform="rotate(14 94 58)" fill={coatColor} />
        </>
      )}

      <circle cx="60" cy="58" r="30" fill={coatColor} />
      <ellipse cx="60" cy="68" rx="16" ry="12" fill="#fffaf5" opacity="0.88" />

      <circle cx="48" cy="53" r="4.2" fill="#1c1917" />
      <circle cx="72" cy="53" r="4.2" fill="#1c1917" />
      <circle cx="49.5" cy="51.5" r="1.4" fill="#ffffff" />
      <circle cx="73.5" cy="51.5" r="1.4" fill="#ffffff" />

      <ellipse cx="60" cy="64" rx="5.2" ry="3.6" fill="#292524" />
      <path
        d="M54 71 Q60 76 66 71"
        stroke="#292524"
        strokeWidth="2.2"
        strokeLinecap="round"
        fill="none"
      />
      {species === 'cat' && (
        <g stroke="#292524" strokeWidth="1.5" strokeLinecap="round" opacity="0.5">
          <line x1="28" y1="64" x2="43" y2="66" />
          <line x1="28" y1="70" x2="43" y2="69" />
          <line x1="77" y1="66" x2="92" y2="64" />
          <line x1="77" y1="69" x2="92" y2="70" />
        </g>
      )}
      <path
        d="M41 88 Q60 98 79 88"
        stroke={accentColor}
        strokeWidth="5"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="60" cy="95" r="4" fill="#facc15" stroke="#a16207" strokeWidth="1" />
    </svg>
  );
}
