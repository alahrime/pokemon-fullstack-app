import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { IV } from '../lib/types';
import { HeartIcon, ShieldIcon, SwordIcon } from './Icons';

const ROWS: [keyof IV, string][] = [
  ['a', 'Attack'],
  ['d', 'Defense'],
  ['s', 'HP'],
];

/** Compact labels, for a narrow card: sword, shield, heart. The track keeps the full word as its accessible name. */
const ICONS: Record<keyof IV, ReactNode> = {
  a: <SwordIcon size={15} />,
  d: <ShieldIcon size={15} />,
  s: <HeartIcon size={15} />,
};

const MAX_IV = 15;
/** Segment boundaries, matching the game's appraisal bar: ticks at 5 and 10, three equal thirds. */
const GROUP = 5;
/** Each segment its own run of equal columns with a 1px spacer column between, so the wider gap adds space
 *  instead of shrinking the tick before it (a margin did: ticks 5 and 10 were 2px narrow, the last third 2px wide). */
/**
 * The fill colour at position `t` along the bar (0.5-15.5, tick edges included): green through 5, yellow at 8, red from
 * 12, hue blended in OKLCH so the steps read even. Chroma climbs and lightness falls as it goes, so a high roll reads
 * hotter as well as redder.
 */
export function ivColor(t: number): string {
  const x = Math.max(1, Math.min(MAX_IV, t));
  const hue = x <= 5 ? 145 - (x - 1) * 2.5 : x <= 8 ? 135 - ((x - 5) * 35) / 3 : Math.max(25, 100 - (x - 8) * 18);
  const chroma = 0.14 + ((x - 1) * 0.07) / 14;
  const light = 0.8 - (x - 1) * 0.012;
  return `oklch(${light.toFixed(3)} ${chroma.toFixed(3)} ${hue.toFixed(1)})`;
}

const TRACK_COLUMNS = Array.from({ length: MAX_IV / GROUP }, () => `repeat(${GROUP}, 1fr)`).join(' 1px ');

/**
 * Flags a value as recently changed so it can flash. Deliberately a state
 * timer rather than an animation token — it should still clear itself when
 * motion is disabled; only the colour transition gets suppressed.
 */
export function useChanged(value: number, ms = 420): boolean {
  const [changed, setChanged] = useState(false);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setChanged(true);
    const t = setTimeout(() => setChanged(false), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return changed;
}

/** The release sparkle: eight points thrown from the tick the drag landed on. Same spark as ShinyBurst. */
const SPARK_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];
const SPARK_MS = 900;

/**
 * One appraisal-style stat row.
 *
 * Modelled on the in-game appraisal bars: a labelled track split into thirds
 * (ticks at 5 and 10), filling warm as the value climbs and lighting up at 15. Unlike the
 * game's read-only display these ticks are the control — clicking tick n sets
 * the IV directly, which beats stepping from 0 to 15 one button press at a
 * time. The -/+ buttons stay for fine adjustment and keyboard use, and the
 * number itself opens for typing.
 */
function StatRow({
  label,
  value,
  onSet,
  onBump,
  size,
  icon,
}: {
  label: string;
  icon?: ReactNode;
  value: number;
  onSet: (v: number) => void;
  onBump: (delta: number) => void;
  size: number;
}) {
  const changed = useChanged(value);
  /** What is typed while the number is open, and what Escape puts back. Null when it is a readout. */
  const [draft, setDraft] = useState<{ text: string; from: number } | null>(null);
  const valueRef = useRef<HTMLButtonElement>(null);
  /** Any other control on the row takes over from the typing. */
  const bump = (d: number) => { setDraft(null); onBump(d); };
  const type = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 2);
    const v = Math.min(MAX_IV, Number(digits));
    setDraft((d) => d && { ...d, text: digits && String(v) });
    // The bar follows every keystroke; an emptied box has no value to follow yet.
    if (digits && v !== value) onSet(v);
  };
  /** Closed from the keyboard, focus goes back to the number rather than to nowhere. */
  const refocus = useRef(false);
  useEffect(() => {
    if (draft || !refocus.current) return;
    refocus.current = false;
    valueRef.current?.focus();
  }, [draft]);
  const perfect = value === MAX_IV;
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  /** Tick centres in px from the track's padding edge, measured when a drag starts — what the drag bubble rides on. */
  const [centers, setCenters] = useState<number[]>([]);
  /** The sparkle thrown on release; `n` keys it so a second release restarts the animation rather than reusing it. */
  const [burst, setBurst] = useState<{ n: number; x: number; v: number } | null>(null);
  useEffect(() => {
    if (!burst) return;
    const t = setTimeout(() => setBurst(null), SPARK_MS);
    return () => clearTimeout(t);
  }, [burst]);

  const measure = (): number[] => {
    const el = trackRef.current;
    if (!el) return [];
    // Absolute children sit inside the border, so offset from the padding edge, not the border box.
    const left = el.getBoundingClientRect().left + el.clientLeft;
    return [...el.querySelectorAll<HTMLElement>('.iv-tick')].map((t) => {
      const b = t.getBoundingClientRect();
      return b.left + b.width / 2 - left;
    });
  };
  /** Where the bubble sits for `v`: over its tick, or at the start of the bar for 0. */
  const xFor = (v: number): number => (v > 0 ? (centers[v - 1] ?? 0) : 0);

  /**
   * Which tick the pointer is over, from its position along the track.
   *
   * Computed from geometry rather than from whichever tick element happens to
   * be under the cursor: during a drag the pointer is captured by the track, so
   * `event.target` stays the track and per-tick handlers never fire. Reading
   * the offset also lets the value follow a pointer that has slid above or
   * below the row, which is what makes a drag feel attached.
   */
  const tickAt = (clientX: number): number => {
    const el = trackRef.current;
    if (!el) return value;
    const r = el.getBoundingClientRect();
    if (r.width <= 0) return value;
    const frac = (clientX - r.left) / r.width;
    return Math.max(0, Math.min(MAX_IV, Math.ceil(frac * MAX_IV)));
  };

  return (
    <div className={`iv-row${perfect ? ' is-perfect' : ''}${dragging ? ' is-dragging' : ''}`}>
      {icon ? <span className="iv-label is-icon" title={label} aria-hidden>{icon}</span> : <span className="iv-label">{label}</span>}

      <div
        ref={trackRef}
        className="iv-track"
        style={{ gridTemplateColumns: TRACK_COLUMNS }}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={MAX_IV}
        aria-valuenow={value}
        onPointerDown={(e) => {
          // Left button / touch / pen only.
          if (e.button !== 0) return;
          e.preventDefault();
          setDraft(null);
          setDragging(true);
          setCenters(measure());
          // Capture so the drag survives leaving the track, and so a pointerup
          // anywhere still ends it.
          e.currentTarget.setPointerCapture(e.pointerId);
          const hit = tickAt(e.clientX);
          // Pressing the tick already set clears to 0, which is otherwise
          // unreachable from the bar. Only on the press — during a drag it
          // would blank the value every time the pointer crossed its own tick.
          onSet(hit === value ? 0 : hit);
        }}
        onPointerMove={(e) => {
          if (!dragging) return;
          const next = tickAt(e.clientX);
          // Only commit real changes — a move within one tick would otherwise
          // dispatch a state update on every pointer event.
          if (next !== value) onSet(next);
        }}
        onPointerUp={(e) => {
          // Sparkle where the selection landed. A press that cleared to 0 picked nothing, so it throws nothing.
          if (dragging && value > 0) setBurst((b) => ({ n: (b?.n ?? 0) + 1, x: xFor(value), v: value }));
          setDragging(false);
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
        onPointerCancel={() => setDragging(false)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
            e.preventDefault();
            onBump(1);
          } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
            e.preventDefault();
            onBump(-1);
          } else if (e.key === 'Home') {
            e.preventDefault();
            onSet(0);
          } else if (e.key === 'End') {
            e.preventDefault();
            onSet(MAX_IV);
          }
        }}
      >
        {Array.from({ length: MAX_IV }, (_, i) => {
          const tick = i + 1;
          return (
            // Presentational only. The track handles pointer input as one
            // surface, which is what lets a press become a drag; a per-tick
            // onClick would fire a second time for the same press.
            <span
              key={tick}
              className={`iv-tick${tick <= value ? ' is-on' : ''}`}
              // Each tick runs from its left edge's colour to its right edge's, and neighbours share an edge colour, so the lit
              // part of the bar is one continuous blend rather than fifteen flat steps.
              style={{ gridColumn: tick + Math.floor(i / GROUP), ['--iv-tick-fill' as string]: `linear-gradient(90deg, ${ivColor(tick - 0.5)}, ${ivColor(tick + 0.5)})` }}
              title={`${label} ${tick}`}
              aria-hidden
            />
          );
        })}

        {dragging && (
          // Rides above the thumb while held: slides tick to tick (a transition on `left`) and rolls the digit in,
          // keyed on the value, so the number visibly travels rather than blinking between readings.
          <span
            className="iv-drag-bubble"
            style={{ left: xFor(value), ['--iv-bubble' as string]: ivColor(Math.max(1, value)) }}
            aria-hidden
          >
            <span key={value} className="iv-drag-num numeric">{value}</span>
          </span>
        )}

        {burst && (
          <span
            key={burst.n}
            className="iv-burst"
            style={{ left: burst.x, ['--c' as string]: ivColor(burst.v) }}
            aria-hidden
          >
            {SPARK_ANGLES.map((a, i) => (
              <i key={a} style={{ ['--a' as string]: `${a}deg`, ['--d' as string]: `${(i % 3) * 40}ms` }} />
            ))}
          </span>
        )}
      </div>

      {draft ? (
        <input
          className="iv-value is-editing numeric"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          autoFocus
          aria-label={`${label}, 0 to ${MAX_IV}`}
          value={draft.text}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => type(e.target.value)}
          onBlur={() => setDraft(null)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              refocus.current = true;
              setDraft(null);
            } else if (e.key === 'Escape') {
              // Only the edit is abandoned, not the dialog it may be in.
              e.stopPropagation();
              refocus.current = true;
              if (draft.from !== value) onSet(draft.from);
              setDraft(null);
            } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault();
              type(String(Math.max(0, value + (e.key === 'ArrowUp' ? 1 : -1))));
            }
          }}
        />
      ) : (
        <button
          ref={valueRef}
          type="button"
          className={`iv-value numeric${changed ? ' is-changing' : ''}`}
          onClick={() => setDraft({ text: String(value), from: value })}
          title={`Type a value for ${label}`}
          aria-label={`Type ${label}, now ${value}`}
        >
          {value}
        </button>
      )}

      <span className="flex gap-[3px]">
        <button
          type="button"
          className="iv-step"
          style={{ width: size, height: size }}
          onClick={() => bump(-1)}
          aria-label={`Decrease ${label}`}
          disabled={value === 0}
        >
          –
        </button>
        <button
          type="button"
          className="iv-step"
          style={{ width: size, height: size }}
          onClick={() => bump(1)}
          aria-label={`Increase ${label}`}
          disabled={value === MAX_IV}
        >
          +
        </button>
      </span>
    </div>
  );
}

export function IVAdjuster({
  iv,
  onBump,
  onSet,
  size = 26,
  icons = false,
}: {
  iv: IV;
  /** Sword, shield and heart in place of the words, where width is short. */
  icons?: boolean;
  onBump: (key: keyof IV, delta: number) => void;
  onSet?: (key: keyof IV, value: number) => void;
  size?: number;
}) {
  return (
    <div className="iv-adjuster">
      {ROWS.map(([k, label]) => (
        <StatRow
          key={k}
          label={label}
          value={iv[k]}
          size={size}
          icon={icons ? ICONS[k] : undefined}
          onBump={(d) => onBump(k, d)}
          onSet={(v) => (onSet ? onSet(k, v) : onBump(k, v - iv[k]))}
        />
      ))}
    </div>
  );
}
