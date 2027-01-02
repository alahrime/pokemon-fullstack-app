import { useId } from 'react';

/**
 * The Mega Evolution emblem: the helix sigil under rainbow glass in a graphite
 * ring. Drawn as vectors, so it is as sharp at 200px as on the 36px thumb of
 * {@link MegaToggle}. Decorative; whatever carries it supplies the name.
 */
export function MegaIcon({ size = 24, className }: { size?: number | string; className?: string }) {
  // Two of these can be on one page, and gradient ids are document-wide.
  const id = useId();
  const glass = `${id}glass`;
  const ring = `${id}ring`;
  const depth = `${id}depth`;
  return (
    <svg width={size} height={size} viewBox="0 0 260 260" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={glass} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff7f8c" />
          <stop offset="0.16" stopColor="#f56fdc" />
          <stop offset="0.33" stopColor="#a47bfa" />
          <stop offset="0.44" stopColor="#7590fb" />
          <stop offset="0.56" stopColor="#69dcf2" />
          <stop offset="0.71" stopColor="#6cf290" />
          <stop offset="0.86" stopColor="#a9f268" />
          <stop offset="1" stopColor="#f2dc5c" />
        </linearGradient>
        <linearGradient id={ring} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6d7076" />
          <stop offset="0.5" stopColor="#45474c" />
          <stop offset="1" stopColor="#2a2b30" />
        </linearGradient>
        <radialGradient id={depth}>
          <stop offset="0.72" stopColor="#0b1030" stopOpacity="0" />
          <stop offset="1" stopColor="#0b1030" stopOpacity="0.5" />
        </radialGradient>
      </defs>
      <circle cx="130" cy="130" r="129" fill={`url(#${ring})`} />
      <circle cx="130" cy="130" r="110" fill="#1b1c22" />
      <circle cx="130" cy="130" r="107" fill={`url(#${glass})`} />
      <circle cx="130" cy="130" r="107" fill={`url(#${depth})`} />
      {/* Outline, then the four windows between the rungs, cut out by even-odd. */}
      <path
        fill="#12142c"
        fillOpacity="0.84"
        fillRule="evenodd"
        d="M148 33C141 62 156 84 172 98C188 112 203 128 203 152C203 184 172 211 120 226C122 196 113 177 98 164C78 148 59 130 59 104C59 76 101 50 148 33Z
          M128 60L105.5 72Q123 78 139 89.5Q129 76 128 60Z
          M90 84L81 94.5Q128 126 181 139.5L172.5 124Q122 112 90 84Z
          M77.5 114L84 128Q128 156 180 169.5L184 159Q129 145 77.5 114Z
          M124.5 169Q135 184 137 201L165 184Q143 179 124.5 169Z"
      />
    </svg>
  );
}
