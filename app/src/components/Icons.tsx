import type { CategoryId } from '../lib/scenarios';

/**
 * Small inline glyphs, authored here rather than pulled from an icon set.
 *
 * Three icons don't justify a dependency, and inline SVG inherits currentColor
 * so they tint with whatever control they sit in — which the segmented buttons
 * need, since the active state inverts.
 *
 * All are drawn on a 24x24 grid with a 1.75 stroke so they sit consistently
 * next to 12-13px label text.
 */

type IconProps = { size?: number; style?: React.CSSProperties };

function svgProps(size: number) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    focusable: false,
  };
}

/** Rank — overall standing within the 4096. */
export function TrophyIcon({ size = 14, style }: IconProps) {
  return (
    <svg {...svgProps(size)} className="icon-svg" style={style}>
      <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" />
      <path d="M7 6H4.5a2.5 2.5 0 0 0 2.5 4" />
      <path d="M17 6h2.5a2.5 2.5 0 0 1-2.5 4" />
      <path d="M12 14v3" />
      <path d="M9 20h6" />
      <path d="M10 17h4l.6 3h-5.2l.6-3Z" />
    </svg>
  );
}

/** Breakpoint — damage you deal. */
export function SwordIcon({ size = 14, style }: IconProps) {
  return (
    <svg {...svgProps(size)} className="icon-svg" style={style}>
      <path d="M20 3v4.5L10.5 17 7 13.5 16.5 4H20Z" />
      <path d="m8.75 15.25-2.5 2.5" />
      <path d="M6.5 15.5 3 19l2 2 3.5-3.5" />
      <path d="m14 10 3.5 3.5" />
    </svg>
  );
}

/** 4096 heatmap — the attack x defense grid. */
export function GridIcon({ size = 14, style }: IconProps) {
  return (
    <svg {...svgProps(size)} className="icon-svg" style={style}>
      <rect x="3.5" y="3.5" width="17" height="17" rx="1.5" />
      <path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17" />
    </svg>
  );
}

/** Damage ruler — banded scale with tick marks. */
export function RulerIcon({ size = 14, style }: IconProps) {
  return (
    <svg {...svgProps(size)} className="icon-svg" style={style}>
      <rect x="2.5" y="8" width="19" height="8" rx="1.5" />
      <path d="M7 8v3M11 8v4M15 8v3M19 8v4" />
    </svg>
  );
}

/** Threshold table — rows of values. */
export function TableIcon({ size = 14, style }: IconProps) {
  return (
    <svg {...svgProps(size)} className="icon-svg" style={style}>
      <rect x="3.5" y="4.5" width="17" height="15" rx="1.5" />
      <path d="M3.5 9.5h17M3.5 14.5h17M10 9.5v10" />
    </svg>
  );
}

/** Matchup flips — a result turning over. */
export function FlipIcon({ size = 14, style }: IconProps) {
  return (
    <svg {...svgProps(size)} className="icon-svg" style={style}>
      <path d="M4 8h11a4 4 0 0 1 0 8H9" />
      <path d="m7 5-3 3 3 3" />
      <path d="m11.5 13-2.5 3 2.5 3" />
    </svg>
  );
}

/** HP — the stamina IV. */
export function HeartIcon({ size = 14, style }: IconProps) {
  return (
    <svg {...svgProps(size)} className="icon-svg" style={style}>
      <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20Z" />
    </svg>
  );
}

/** Bulkpoint — damage you take. */
export function ShieldIcon({ size = 14, style }: IconProps) {
  return (
    <svg {...svgProps(size)} className="icon-svg" style={style}>
      <path d="M12 3l7 3v5.5c0 4.2-2.9 7.9-7 9.5-4.1-1.6-7-5.3-7-9.5V6l7-3Z" />
    </svg>
  );
}

/** View: the ranking as a deck of cards. */
export function CardsIcon({ size = 14, style }: IconProps) {
  return (
    <svg {...svgProps(size)} className="icon-svg" style={style}>
      <rect x="3.5" y="6.5" width="11" height="14" rx="1.5" />
      <path d="M8 3.5h11a1.5 1.5 0 0 1 1.5 1.5v12.5" />
    </svg>
  );
}

/** View: who answers whom, as joined nodes. */
export function WebIcon({ size = 14, style }: IconProps) {
  return (
    <svg {...svgProps(size)} className="icon-svg" style={style}>
      <path d="M12 6.5 5.5 17M12 6.5 18.5 17M7.5 18.5h9" />
      <circle cx="12" cy="4.5" r="2.2" fill="currentColor" />
      <circle cx="4.8" cy="18.5" r="2.2" fill="currentColor" />
      <circle cx="19.2" cy="18.5" r="2.2" fill="currentColor" />
    </svg>
  );
}

/** The CATEGORY_MARK vocabulary, drawn: the text glyphs vary by font, and U+26A1 arrives as a colour emoji. */
const ROLE_PATH: Record<CategoryId, string> = {
  overall: 'M12 2 22 12 12 22 2 12ZM12 5.6 5.6 12l6.4 6.4 6.4-6.4ZM12 8.6 15.4 12 12 15.4 8.6 12Z',
  leads: 'M5 3 21 12 5 21Z',
  closers: 'M4 4H20V20H4Z',
  switches: 'M15 3l6 5-6 5V9.5H3v-3h12ZM9 11l-6 5 6 5v-3.5h12v-3H9Z',
  chargers: 'M14 1 4 14h6.5L9 23 20 9.5h-7Z',
  attackers: 'M12 1l2.8 8.2L23 12l-8.2 2.8L12 23l-2.8-8.2L1 12l8.2-2.8Z',
  consistency: 'M3 4.5h18v3H3ZM3 10.5h18v3H3ZM3 16.5h18v3H3Z',
};
export function RoleIcon({ id, size = 14, style }: IconProps & { id: CategoryId }) {
  return (
    <svg {...svgProps(size)} className="icon-svg" style={style}>
      <path d={ROLE_PATH[id]} fill="currentColor" fillRule="evenodd" stroke="none" />
    </svg>
  );
}
