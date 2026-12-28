import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { useAppState } from '../state/AppState';
import { LEAGUE_BY_ID, parseRef, ratedFastIdx, speciesOf } from '../lib/data';
import { defaultSpreadFor } from '../lib/engine';
import { CATEGORIES, type CategoryId } from '../lib/scenarios';
import { META_N, metaField, metaRows, pairRatings, hasPair, ratingAt, searchRows, typeShare, type ShieldView } from '../lib/meta';
import { ENGINE_REV } from '../lib/rankings';
import { typeIconUrl } from '../lib/pokemonTypes';
import { CardsIcon, RoleIcon, WebIcon } from '../components/Icons';
import { SegButton, SegGroup } from '../components/Seg';
import { MetaCard } from '../components/meta/MetaCard';
import { MetaDossier } from '../components/meta/MetaDossier';
import { MetaWeb } from '../components/meta/MetaWeb';
import { WebConsole } from '../components/meta/WebConsole';
import { DeckSearch } from '../components/DeckSearch';
import { MegaSeg } from '../components/MegaSeg';
import { TipLayer } from '../components/meta/TipLayer';
import { useMetaMatrix } from '../components/meta/useMetaMatrix';
import { useWebRoster } from '../components/meta/useWebRoster';

type View = 'cards' | 'web';
const VIEWS: { id: View; label: string; Icon: typeof WebIcon; blurb: string }[] = [
  { id: 'cards', label: 'Cards', Icon: CardsIcon, blurb: 'The ranking as a deck of cards, best first' },
  { id: 'web', label: 'Counter web', Icon: WebIcon, blurb: 'Who answers whom: each Pokémon joined to its hardest counter' },
];

/**
 * Cards down after so many deals: about 30 at a time, rounded up to whole rows
 * so none is left alone, until the whole ranking is down. Only the very last
 * row can be short.
 */
export const dealtAfter = (deals: number, cols: number, left: number) => Math.min(left, deals * cols * Math.ceil(30 / cols));

/** Typing settles before the deck is re-dealt: each deal can start a run of simulated battles. */
const SEARCH_MS = 120;

/** How many cards the grid lays side by side. Read off the layout, so the CSS stays the only place a card's width is written. */
function useDeckCols() {
  const [grid, setGrid] = useState<HTMLElement | null>(null);
  const [cols, setCols] = useState(3);
  useLayoutEffect(() => {
    if (!grid || typeof ResizeObserver === 'undefined') return;
    const read = () => {
      if (grid.offsetWidth) setCols(getComputedStyle(grid).gridTemplateColumns.split(' ').length);
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(grid);
    return () => ro.disconnect();
  }, [grid]);
  return { cols, gridRef: setGrid };
}

/**
 * The live rankings board — the bulk of the landing page.
 *
 * Lazily loaded on its own: it reads rankings.json through lib/meta, and the
 * entry chunk must not carry that artefact.
 */
export default function MetaBoard() {
  const { state, patch } = useAppState();
  const { deckQuery } = state;
  const [role, setRole] = useState<CategoryId>('overall');
  // Re-dealing the deck is the heaviest render on the page. Deferred, the button pressed lights at once and the cards
  // follow, and a second press before they land replaces the first instead of queueing behind it.
  const league = useDeferredValue(state.league);
  const megas = useDeferredValue(state.megas);
  const cat = useDeferredValue(role);
  const [view, setView] = useState<View>('cards');
  /** The open dossier's shield view, kept while walking from one Pokémon to the next. The board itself reads the average. */
  const [shields, setShields] = useState<ShieldView>('avg');
  /** Deals of whole rows on the table. */
  const [deals, setDeals] = useState(1);
  const roster = useWebRoster(league, megas);
  const { cols, gridRef } = useDeckCols();
  /** The type under the pointer, lit in the makeup bar. */
  const [hot, setHot] = useState<string | null>(null);
  // Held with its league, so switching league closes a dossier rather than re-reading it in a league it is not in.
  const [opened, setOpened] = useState<{ league: string; ref: string } | null>(null);
  const open = opened?.league === league ? opened.ref : null;
  const setOpen = useCallback((ref: string | null) => setOpened(ref ? { league, ref } : null), [league]);

  /** The filter's text, once typing has paused. */
  const [query, setQuery] = useState(deckQuery.trim());
  useEffect(() => {
    const id = setTimeout(() => {
      const q = deckQuery.trim();
      if (q === query) return;
      setQuery(q);
      setDeals(1);
      // A search is for cards, so it brings them back from the web.
      if (q) setView('cards');
    }, SEARCH_MS);
    return () => clearTimeout(id);
  }, [deckQuery, query]);

  const all = useMemo(() => metaRows(league, cat, megas), [league, cat, megas]);
  const rows = useMemo(() => searchRows(all, query), [all, query]);
  /** Matches the Megas switch is hiding, offered only when there is nothing else to show. */
  const hiddenMegas = useMemo(
    () => (rows.length || megas ? 0 : searchRows(metaRows(league, cat, true), query).length),
    [rows, megas, league, cat, query],
  );
  const field = useMemo(() => metaField(league, META_N, megas), [league, megas]);
  const dealt = dealtAfter(deals, cols, rows.length);
  const next = dealtAfter(deals + 1, cols, rows.length) - dealt;
  const cards = useMemo(() => rows.slice(0, dealt), [rows, dealt]);
  const cardRefs = useMemo(() => cards.map((r) => r.ref), [cards]);
  const simRows = useMemo(() => [...new Set([...field, ...cardRefs])], [field, cardRefs]);
  const graph = roster.refs;
  const cardsUp = view === 'cards';
  const sim = useMetaMatrix(league, cardsUp ? simRows : graph, cardsUp ? field : graph);
  const fought = cardsUp ? field.length : graph.length;
  const share = useMemo(() => typeShare(field, (r) => speciesOf(r)?.types ?? []), [field]);

  const records = useMemo(() => {
    void sim.done;
    return new Map(cardRefs.map((ref) => [ref, recordOf(ref)]));

    function recordOf(ref: string) {
    let wins = 0;
    let losses = 0;
    let of = 0;
    for (const f of field) {
      if (f === ref) continue;
      if (!hasPair(league, ref, f)) return null;
      const v = ratingAt(pairRatings(league, ref, f), 'avg');
      of++;
      if (v > 500) wins++;
      else if (v < 500) losses++;
    }
    return { wins, losses, of };
    }
  }, [cardRefs, field, league, sim.done]);

  const report = useCallback(
    (ref: string) => {
      const { id, shadow } = parseRef(ref);
      patch({ species: id, shadow, moveIdx: 0, chargeIds: [], screen: 'report' });
    },
    [patch],
  );
  const battle = useCallback(
    (a: string, b: string) => {
      const ivOf = (r: string) => {
        const s = defaultSpreadFor(r, league);
        return { a: s.a, d: s.d, s: s.s };
      };
      patch({
        battleA: a, battleB: b,
        fastA: ratedFastIdx(a, league), fastB: ratedFastIdx(b, league),
        chargeIdsA: [], chargeIdsB: [],
        ivA: ivOf(a), ivB: ivOf(b),
        bestBuddyA: false, bestBuddyB: false,
        startHpA: null, startHpB: null,
        battleMode: 'single',
        screen: 'battle',
      });
    },
    [patch, league],
  );
  const close = useCallback(() => setOpen(null), [setOpen]);

  const lg = LEAGUE_BY_ID.get(league)!;
  return (
    <section className="meta-board" aria-label={`${lg.name} live rankings`}>
      <div className="meta-controls meta-plate">
        <div className="meta-control is-role">
          <SegGroup className="seg-lit meta-roles" label="Role">
            {CATEGORIES.map((c) => (
              <SegButton key={c.id} active={role === c.id} onClick={() => { setRole(c.id); setDeals(1); }} title={c.blurb}>
                <RoleIcon id={c.id} />
                {c.label}
              </SegButton>
            ))}
          </SegGroup>
        </div>
        <div className="meta-control is-view">
          <SegGroup className="seg-lit" label="View">
            {VIEWS.map((v) => (
              <SegButton key={v.id} active={view === v.id} onClick={() => setView(v.id)} title={v.blurb}>
                <v.Icon />
                <span className="meta-view-name">{v.label}</span>
              </SegButton>
            ))}
          </SegGroup>
        </div>
        <div className="meta-control is-megas">
          <span className="hud-label" aria-hidden="true">Megas</span>
          <MegaSeg className="seg-lit" compact />
        </div>
        <DeckSearch />
      </div>

      {/* What the head of the format is made of, weighted toward the top. One pill a type, as wide as its share. */}
      <div className="meta-share meta-plate">
        <span className="hud-label" id="meta-share-title">Meta makeup · top {field.length}</span>
        <ul className={`meta-share-bar${hot ? ' has-hot' : ''}`} aria-labelledby="meta-share-title" onPointerLeave={() => setHot(null)}>
          {share.map((s) => (
            <li
              key={s.type}
              className={`meta-share-seg${hot === s.type ? ' is-hot' : ''}`}
              style={{ flexGrow: s.share, ['--type' as string]: `var(--type-${s.type})` }}
              data-tip={`share|${s.type}`}
              onPointerEnter={() => setHot(s.type)}
            >
              <span className="meta-share-face">
                <img src={typeIconUrl(s.type)} alt="" />
                <span className="meta-share-name">{s.type}</span>
                <b className="numeric">{(s.share * 100).toFixed(0)}%</b>
              </span>
            </li>
          ))}
        </ul>
        <div className={`meta-sim${sim.ready ? ' is-ready' : ''}`} title={`Engine rev ${ENGINE_REV(league)}`}>
          <span className="meta-sim-dot" aria-hidden="true" />
          {/* The percentage sits outside the live region: inside it, every tick was announced. */}
          <span role="status">
            {sim.ready ? `Live · ${(fought * (fought - 1) / 2).toLocaleString()} matchups` : 'Simulating the meta'}
          </span>
          {!sim.ready && (
            <>
              <span className="numeric" aria-hidden="true">{Math.round(sim.progress * 100)}%</span>
              <span className="meta-sim-bar" aria-hidden="true"><span style={{ width: `${sim.progress * 100}%` }} /></span>
            </>
          )}
        </div>
      </div>

      <span role="status" className="sr-only">
        {query && `${rows.length.toLocaleString()} ${rows.length === 1 ? 'card matches' : 'cards match'} ${query}`}
      </span>

      {view === 'cards' && (
        <>
          <ol className="meta-grid" ref={gridRef} key={`${league}-${cat}`}>
            {cards.map((r, i) => (
              <li key={r.ref} style={{ ['--i' as string]: Math.min(i % (cols * Math.ceil(30 / cols)), 20) }}>
                <MetaCard refId={r.ref} league={league} rank={r.rank} score={r.score} cat={cat} megas={megas} record={records.get(r.ref) ?? null} selected={open === r.ref} onOpen={setOpen} />
              </li>
            ))}
          </ol>
          {rows.length === 0 && (
            <div className="meta-none">
              <p>No card matches “{query}”.</p>
              {hiddenMegas > 0 && (
                <button type="button" className="btn btn-primary" onClick={() => patch({ megas: true })}>
                  Include Megas ({hiddenMegas})
                </button>
              )}
              <button type="button" className="btn btn-secondary" onClick={() => patch({ deckQuery: '' })}>Clear search</button>
            </div>
          )}
          <div className="meta-more">
            {next > 0 && (
              <button type="button" className="btn btn-primary" onClick={() => setDeals((n) => n + 1)} title={`${cards.length.toLocaleString()} of ${rows.length.toLocaleString()} on the table`}>
                <CardsIcon /> Deal {next} more
              </button>
            )}
            <button type="button" className="btn btn-secondary" onClick={() => patch({ screen: 'rankings' })}>
              All {all.length.toLocaleString()} ranked in {lg.name} →
            </button>
          </div>
        </>
      )}

      {view === 'web' && (
        <>
          <WebConsole roster={roster} onOpen={setOpen} />
          <MetaWeb league={league} refs={graph} shields="avg" done={sim.done} onOpen={setOpen} rank={roster.rank} fresh={roster.fresh} leaving={roster.leaving} onRemove={roster.remove} />
        </>
      )}

      <TipLayer league={league} field={field} shown={cardsUp ? cardRefs : graph} megas={megas} />
      {open && (
        <MetaDossier
          refId={open}
          league={league}
          field={field}
          shields={shields}
          megas={megas}
          onShields={setShields}
          onPick={setOpen}
          onClose={close}
          onReport={report}
          onBattle={battle}
        />
      )}
    </section>
  );
}
