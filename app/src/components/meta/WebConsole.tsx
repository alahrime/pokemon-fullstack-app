import { useLayoutEffect, useRef } from 'react';
import { displayName, parseRef, speciesOf } from '../../lib/data';
import { WEB_DEFAULT, WEB_MAX, isEdited } from '../../lib/webRoster';
import { confirmDialog } from '../ConfirmDialog';
import { SpeciesSearch } from '../SpeciesSearch';
import { Sprite } from '../Sprite';
import { FieldSize } from './FieldSize';
import type { WebRosterState } from './useWebRoster';

/** Asks first, then takes it out. Shared by the tray, the node's own button and the Delete key. */
export async function askRemove(ref: string, remove: (ref: string) => void): Promise<boolean> {
  const name = displayName(ref);
  const ok = await confirmDialog({
    title: 'Remove from the web',
    body: `${name} and every line to and from it will leave this league's counter web. You can add it back from the search.`,
    confirmLabel: `Remove ${name}`,
    danger: true,
  });
  if (ok) remove(ref);
  return ok;
}

/**
 * The counter web's controls: how much of the ranking to fill in, a search over
 * everything legal in the league, and the roster itself, one chip each.
 */
export function WebConsole({ roster, onOpen }: { roster: WebRosterState; onOpen: (ref: string) => void }) {
  const { web, refs, rank, ranked, eligible, add, remove, setTop, replace, said, fresh, leaving } = roster;
  const tray = useRef<HTMLUListElement>(null);

  // A new chip lands wherever its rank puts it, which in a long tray can be out of sight. Only the tray scrolls.
  useLayoutEffect(() => {
    const box = tray.current;
    const chip = fresh && box?.querySelector<HTMLElement>('.is-new');
    if (box && chip) box.scrollTop = chip.offsetTop - box.clientHeight / 2 + chip.offsetHeight / 2;
  }, [fresh, refs]);

  // The chip that held focus is gone, so its neighbour takes it; otherwise the keyboard starts over from the top of the page.
  const gone = useRef<{ ref: string; at: number } | null>(null);
  useLayoutEffect(() => {
    if (!gone.current || refs.includes(gone.current.ref)) return;
    const xs = tray.current?.querySelectorAll<HTMLElement>('.wc-x');
    xs?.[Math.min(gone.current.at, xs.length - 1)]?.focus({ preventScroll: true });
    gone.current = null;
  }, [refs]);
  const askChip = async (ref: string, at: number) => {
    await askRemove(ref, (r) => { gone.current = { ref, at }; remove(r); });
  };

  const askReset = async () => {
    if (await confirmDialog({
      title: 'Reset the web',
      body: `Your added and removed Pokémon will be forgotten, and the web goes back to the top ${WEB_DEFAULT.top}.`,
      confirmLabel: 'Reset web',
      danger: true,
    })) replace(WEB_DEFAULT);
  };
  const askClear = async () => {
    if (await confirmDialog({
      title: 'Clear the web',
      body: `All ${refs.length} Pokémon will be removed, so you can build a web from nothing.`,
      confirmLabel: 'Clear web',
      danger: true,
    })) replace({ top: 0, added: [], removed: [] });
  };

  return (
    <section className="wc meta-plate" aria-label="Counter web roster">
      <div className="wc-top">
        <SpeciesSearch
          id="web-add"
          value=""
          onChange={add}
          includeShadow
          restrictTo={eligible}
          startEmpty
          placeholder="Add any Pokémon legal in this league…"
          className="wc-search"
        />
        <div className="wc-actions">
          <span className="numeric wc-count"><b>{refs.length}</b> / {WEB_MAX}</span>
          <button type="button" className="btn btn-sm btn-secondary" disabled={!isEdited(web) && web.top === WEB_DEFAULT.top} onClick={askReset}>Reset</button>
          <button type="button" className="btn btn-sm btn-secondary" disabled={!refs.length} onClick={askClear}>Clear all</button>
        </div>
      </div>
      <FieldSize value={web.top} max={Math.min(WEB_MAX, ranked.length)} onChange={setTop} />
      {refs.length > 0 && (
        <ul className="wc-tray" aria-label="In the web" ref={tray}>
          {refs.map((r, i) => {
            const sp = speciesOf(r)!;
            const name = displayName(r);
            return (
              <li
                key={r}
                className={`wc-chip${r === fresh ? ' is-new' : ''}${r === leaving ? ' is-leaving' : ''}${web.added.includes(r) ? ' is-added' : ''}`}
                style={{ ['--t1' as string]: `var(--type-${sp.types[0]})` }}
              >
                <button type="button" className="wc-open" onClick={() => onOpen(r)} title={`Open ${name}`}>
                  <Sprite sprite={sp.sprite} dex={sp.dex} size={28} shadow={parseRef(r).shadow} />
                  <span className="wc-name">{name}</span>
                  <span className="numeric wc-rank">{rank.has(r) ? `#${rank.get(r)}` : 'Unranked'}</span>
                </button>
                <button type="button" className="wc-x" onClick={() => void askChip(r, i)} aria-label={`Remove ${name} from the web`}>
                  <span aria-hidden="true">✕</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <span role="status" className="sr-only">{said}</span>
    </section>
  );
}
