import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { displayName, everyRefFor, speciesOf } from '../../lib/data';
import { isMega } from '../../lib/engine';
import { metaRows } from '../../lib/meta';
import type { LeagueId } from '../../lib/types';
import { WEB_DEFAULT, addToWeb, readWebs, removeFromWeb, webRefs, writeWebs, type WebRoster } from '../../lib/webRoster';

/** How long a node takes to dissolve before it is really gone. */
const LEAVE_MS = 260;
const still = () =>
  document.documentElement.dataset.motion === 'off' ||
  (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);

/** The counter web's roster: one per league, remembered between visits. */
export function useWebRoster(league: LeagueId, megas: boolean) {
  const [webs, setWebs] = useState(readWebs);
  const web = webs[league] ?? WEB_DEFAULT;
  /** The last edit, for the one-shot effects and the spoken status. Held with its league so it does not replay in another. */
  const [last, setLast] = useState<{ league: LeagueId; ref: string; kind: 'in' | 'leaving' | 'out' | 'already' } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const ranked = useMemo(() => metaRows(league, 'overall', megas).map((r) => r.ref), [league, megas]);
  const rank = useMemo(() => new Map(ranked.map((r, i) => [r, i + 1])), [ranked]);
  const eligible = useMemo(
    () => new Set(everyRefFor(league).filter((r) => megas || !isMega(speciesOf(r)!))),
    [league, megas],
  );
  // The slider tracks the hand; the picture follows when it can.
  const drawn = useDeferredValue(web);
  const refs = useMemo(() => webRefs(drawn, ranked, eligible), [drawn, ranked, eligible]);

  const edit = useCallback((f: (w: WebRoster) => WebRoster) => setWebs((all) => ({ ...all, [league]: f(all[league] ?? WEB_DEFAULT) })), [league]);
  useEffect(() => writeWebs(webs), [webs]);

  const add = useCallback((ref: string) => {
    const had = refs.includes(ref);
    // Pinned either way: a pick made by hand stays when the slider shrinks past it.
    edit((w) => addToWeb(w, ref));
    setLast({ league, ref, kind: had ? 'already' : 'in' });
  }, [edit, league, refs]);

  const remove = useCallback((ref: string) => {
    const go = () => {
      edit((w) => removeFromWeb(w, ref));
      setLast({ league, ref, kind: 'out' });
    };
    if (still()) return go();
    setLast({ league, ref, kind: 'leaving' });
    timer.current = setTimeout(go, LEAVE_MS);
  }, [edit, league]);

  const setTop = useCallback((top: number) => edit((w) => ({ ...w, top })), [edit]);
  const replace = useCallback((w: WebRoster) => { edit(() => w); setLast(null); }, [edit]);

  const now = last?.league === league ? last : null;
  const said = !now || now.kind === 'leaving' ? ''
    : `${displayName(now.ref)} ${now.kind === 'in' ? 'added to the web' : now.kind === 'out' ? 'removed from the web' : 'is already in the web'}`;
  return {
    web, refs, rank, ranked, eligible, add, remove, setTop, replace, said,
    fresh: now && (now.kind === 'in' || now.kind === 'already') ? now.ref : null,
    leaving: now?.kind === 'leaving' ? now.ref : null,
  };
}
export type WebRosterState = ReturnType<typeof useWebRoster>;
