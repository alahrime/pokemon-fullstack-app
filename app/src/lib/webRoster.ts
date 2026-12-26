import type { LeagueId } from './types';

/**
 * Who is in the counter web: the head of the ranking, edited by hand.
 *
 * Three parts rather than one list, so an edit outlives the slider. `top` ranks
 * are filled in from the Overall ranking, `removed` are never filled in, and
 * `added` are always there, however far down the ranking (or off it) they sit.
 * With `top` at 0 the web is exactly the hand-picked list.
 */
export interface WebRoster {
  top: number;
  added: string[];
  removed: string[];
}

export const WEB_DEFAULT: WebRoster = { top: 24, added: [], removed: [] };
/** The most nodes a web holds; past this a sprite is too small to recognise. */
export const WEB_MAX = 200;

const without = (list: readonly string[], ref: string) => list.filter((r) => r !== ref);

export const addToWeb = (w: WebRoster, ref: string): WebRoster => ({
  ...w,
  added: [...without(w.added, ref), ref].slice(-WEB_MAX),
  removed: without(w.removed, ref),
});

export const removeFromWeb = (w: WebRoster, ref: string): WebRoster => ({
  ...w,
  added: without(w.added, ref),
  removed: [...without(w.removed, ref), ref],
});

export const isEdited = (w: WebRoster) => w.added.length > 0 || w.removed.length > 0;

/**
 * The web's members in ranking order, unranked picks last.
 *
 * `eligible` drops picks that do not apply right now (a Mega while Megas are
 * excluded) without forgetting them. Hand-picked ones take their places first,
 * so at the cap it is the tail of the ranking that gives way.
 */
export function webRefs(w: WebRoster, ranked: readonly string[], eligible: ReadonlySet<string>): string[] {
  const added = w.added.filter((r) => eligible.has(r));
  const out = new Set(w.removed);
  const pinned = new Set(added);
  const fill = ranked.slice(0, w.top).filter((r) => !out.has(r) && !pinned.has(r));
  const place = new Map(ranked.map((r, i) => [r, i]));
  const at = (r: string) => place.get(r) ?? ranked.length;
  return [...added, ...fill].slice(0, WEB_MAX).sort((a, b) => at(a) - at(b));
}

const KEY = 'paragon.web.v1';
type Stored = Partial<Record<LeagueId, WebRoster>>;

const isRefs = (x: unknown): x is string[] => Array.isArray(x) && x.every((r) => typeof r === 'string');

/** Anything unreadable falls back to the default for that league: a corrupt entry must not take the page with it. */
export function readWebs(): Stored {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    if (!raw || typeof raw !== 'object') return {};
    return Object.fromEntries(Object.entries(raw).filter(([, w]) =>
      !!w && Number.isInteger(w.top) && w.top >= 0 && w.top <= WEB_MAX && isRefs(w.added) && isRefs(w.removed)));
  } catch {
    return {};
  }
}

export function writeWebs(all: Stored): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Storage full or blocked: the web still works, it just is not remembered.
  }
}
