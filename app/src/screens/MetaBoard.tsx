import { useCallback, useDeferredValue, useLayoutEffect, useMemo, useState } from 'react';
import { useAppState } from '../state/AppState';
import { LEAGUE_BY_ID, parseRef, ratedFastIdx, speciesOf } from '../lib/data';
import { defaultSpreadFor } from '../lib/engine';
import { CATEGORIES, type CategoryId } from '../lib/scenarios';
import { META_N, metaField, metaRows, pairRatings, hasPair, ratingAt, typeShare, type ShieldView } from '../lib/meta';
import { ENGINE_REV } from '../lib/rankings';
import { typeIconUrl } from '../lib/pokemonTypes';
import { CardsIcon, GridIcon, RoleIcon, WebIcon } from '../components/Icons';
import { SegButton, SegGroup } from '../components/Seg';
import { MetaCard } from '../components/meta/MetaCard';
import { MetaDossier } from '../components/meta/MetaDossier';
import { FieldSize } from '../components/meta/FieldSize';
import { MetaMatrix } from '../components/meta/MetaMatrix';
import { MetaWeb } from '../components/meta/MetaWeb';
import { MegaSeg } from '../components/MegaSeg';
import { ShieldSeg } from '../components/meta/ShieldSeg';
import { TipLayer } from '../components/meta/TipLayer';
import { useMetaMatrix } from '../components/meta/useMetaMatrix';

type View = 'cards' | 'matrix' | 'web';
const VIEWS: { id: View; label: string; Icon: typeof GridIcon; blurb: string }[] = [
  { id: 'cards', label: 'Cards', Icon: CardsIcon, blurb: 'The ranking as a deck of cards, best first' },
  { id: 'matrix', label: 'Matrix', Icon: GridIcon, blurb: 'The head of the meta fought against itself' },
  { id: 'web', label: 'Counter web', Icon: WebIcon, blurb: 'Who answers whom: each Pokémon joined to its hardest counter' },
];

/**
 * Cards under the top row after so many deals: about 30 at a time, rounded up
 * to whole rows so none is left alone, until the whole ranking is down. Only
 * the very last row can be short.
 */
export const dealtAfter = (deals: number, cols: number, left: number) => Math.min(left, deals * cols * Math.ceil(30 / cols));

/** How many cards the grid lays side by side, and how many ranks fit the top row. Read off the layout, so the CSS stays the only place a card's width is written. */
function useDeckShape() {
  const [grid, setGrid] = useState<HTMLElement | null>(null);
  const [shape, setShape] = useState({ cols: 3, top: 3 });
  useLayoutEffect(() => {
    if (!grid || typeof ResizeObserver === 'undefined') return;
    const read = () => {
      if (!grid.offsetWidth) return;
      const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
      const top = grid.offsetWidth >= 1800 ? 7 : grid.offsetWidth >= 1160 ? 5 : 3;
      setShape((p) => (p.cols === cols && p.top === top ? p : { cols, top }));
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(grid);
    return () => ro.disconnect();
  }, [grid]);
  return { ...shape, gridRef: setGrid };
}
/** How many the matrix and the web open with; the slider takes them from 5 to 200. */
const GRAPH_N = 24;
const GRAPH_MAX = 200;

/**
 * The live rankings board — the bulk of the landing page.
 *
 * Lazily loaded on its own: it reads rankings.json through lib/meta, and the
 * entry chunk (which the landing hero is in) must not carry that artefact.
 */
export default function MetaBoard() {
  const { state, patch } = useAppState();
  const { league, megas } = state;
  const [cat, setCat] = useState<CategoryId>('overall');
  const [view, setView] = useState<View>('cards');
  const [shields, setShields] = useState<ShieldView>('avg');
  /** Deals of whole rows on the table. */
  const [deals, setDeals] = useState(1);
  const [size, setSize] = useState(GRAPH_N);
  // The slider tracks the hand; the picture follows when it can.
  const drawn = useDeferredValue(size);
  const { cols, top, gridRef } = useDeckShape();
  /** The type under the pointer, lit in the makeup bar and its legend together. */
  const [hot, setHot] = useState<string | null>(null);
  // Held with its league, so switching league closes a dossier rather than re-reading it in a league it is not in.
  const [opened, setOpened] = useState<{ league: string; ref: string } | null>(null);
  const open = opened?.league === league ? opened.ref : null;
  const setOpen = useCallback((ref: string | null) => setOpened(ref ? { league, ref } : null), [league]);

  const rows = useMemo(() => metaRows(league, cat, megas), [league, cat, megas]);
  const field = useMemo(() => metaField(league, META_N, megas), [league, megas]);
  const left = rows.length - top;
  const dealt = dealtAfter(deals, cols, left);
  const next = dealtAfter(deals + 1, cols, left) - dealt;
  const cards = useMemo(() => rows.slice(0, top + dealt), [rows, top, dealt]);
  const cardRefs = useMemo(() => cards.map((r) => r.ref), [cards]);
  const simRows = useMemo(() => [...new Set([...field, ...cardRefs])], [field, cardRefs]);
  const graph = useMemo(() => metaField(league, drawn, megas), [league, drawn, megas]);
  const cardsUp = view === 'cards';
  const sim = useMetaMatrix(league, cardsUp ? simRows : graph, cardsUp ? field : graph);
  const fought = cardsUp ? field.length : graph.length;
  const share = useMemo(() => typeShare(field, (r) => speciesOf(r)?.types ?? []), [field]);
  const category = CATEGORIES.find((c) => c.id === cat)!;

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
      const v = ratingAt(pairRatings(league, ref, f), shields);
      of++;
      if (v > 500) wins++;
      else if (v < 500) losses++;
    }
    return { wins, losses, of };
    }
  }, [cardRefs, field, league, shields, sim.done]);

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
  const podium = view === 'cards' ? cards.slice(0, top) : [];
  const rest = view === 'cards' ? cards.slice(top) : [];

  return (
    <section className="meta-board" aria-label={`${lg.name} live rankings`}>
      <div className="meta-controls meta-plate">
        <div className="meta-control is-role">
          <span className="hud-label" aria-hidden="true">Role</span>
          <SegGroup className="seg-lit meta-roles" label="Role">
            {CATEGORIES.map((c) => (
              <SegButton key={c.id} active={cat === c.id} onClick={() => { setCat(c.id); setDeals(1); }} title={c.blurb}>
                <RoleIcon id={c.id} />
                {c.label}
              </SegButton>
            ))}
          </SegGroup>
        </div>
        <div className="meta-control">
          <span className="hud-label" aria-hidden="true">View</span>
          <SegGroup className="seg-lit" label="View">
            {VIEWS.map((v) => (
              <SegButton key={v.id} active={view === v.id} onClick={() => setView(v.id)} title={v.blurb}>
                <v.Icon />
                {v.label}
              </SegButton>
            ))}
          </SegGroup>
        </div>
        <div className="meta-control">
          <span className="hud-label" aria-hidden="true">Shields</span>
          <ShieldSeg value={shields} onChange={setShields} />
        </div>
        <div className="meta-control">
          <span className="hud-label" aria-hidden="true">Megas</span>
          <MegaSeg className="seg-lit" />
        </div>
      </div>

      {/* What the head of the format is made of, weighted toward the top. */}
      <div className="meta-share meta-plate">
        <div className="meta-share-head">
          <span className="hud-label" id="meta-share-title">Meta makeup · top {field.length}</span>
          <div className={`meta-sim${sim.ready ? ' is-ready' : ''}`}>
            <span className="meta-sim-dot" aria-hidden="true" />
            {/* The percentage sits outside the live region: inside it, every tick was announced. */}
            <span role="status">
              {sim.ready ? `Live · ${(fought * (fought - 1) / 2).toLocaleString()} matchups · rev ${ENGINE_REV(league)}` : 'Simulating the meta'}
            </span>
            {!sim.ready && (
              <>
                <span className="numeric" aria-hidden="true">{Math.round(sim.progress * 100)}%</span>
                <span className="meta-sim-bar" aria-hidden="true"><span style={{ width: `${sim.progress * 100}%` }} /></span>
              </>
            )}
          </div>
        </div>
        {/* The bar is the picture; the list under it names every segment, so only the list is read out. */}
        <div className={`meta-share-bar${hot ? ' has-hot' : ''}`} aria-hidden="true" onPointerLeave={() => setHot(null)}>
          {share.map((s) => (
            <span
              key={s.type}
              className={`meta-share-seg${hot === s.type ? ' is-hot' : ''}`}
              style={{ flexGrow: s.share, ['--type' as string]: `var(--type-${s.type})` }}
              data-tip={`type|${s.type}`}
              onPointerEnter={() => setHot(s.type)}
            >
              {s.share > 0.045 && <img src={typeIconUrl(s.type)} alt="" />}
            </span>
          ))}
        </div>
        <ul className="meta-share-legend" aria-labelledby="meta-share-title" onPointerLeave={() => setHot(null)}>
          {share.map((s) => (
            <li
              key={s.type}
              className={`meta-share-key${hot === s.type ? ' is-hot' : ''}`}
              data-tip={`type|${s.type}`}
              style={{ ['--type' as string]: `var(--type-${s.type})` }}
              onPointerEnter={() => setHot(s.type)}
            >
              <img src={typeIconUrl(s.type)} alt="" />
              <span className="meta-share-name">{s.type}</span>
              <b className="numeric">{(s.share * 100).toFixed(0)}%</b>
            </li>
          ))}
        </ul>
      </div>

      {view === 'cards' && (
        <>
          <p className="meta-blurb text-muted">{category.blurb}</p>
          <ol className={`meta-podium is-top${top}`} aria-label={`Top ${top}`}>
            {podium.map((r, i) => (
              <li key={r.ref}>
                <MetaCard hero={i < 3} refId={r.ref} league={league} rank={i + 1} score={r.score} cat={cat} megas={megas} record={records.get(r.ref) ?? null} selected={open === r.ref} onOpen={setOpen} />
              </li>
            ))}
          </ol>
          <ol className="meta-grid" start={top + 1} ref={gridRef} key={`${league}-${cat}`}>
            {rest.map((r, i) => (
              <li key={r.ref} style={{ ['--i' as string]: Math.min(i % (cols * Math.ceil(30 / cols)), 20) }}>
                <MetaCard refId={r.ref} league={league} rank={i + top + 1} score={r.score} cat={cat} megas={megas} record={records.get(r.ref) ?? null} selected={open === r.ref} onOpen={setOpen} />
              </li>
            ))}
          </ol>
          <div className="meta-more">
            {next > 0 && (
              <button type="button" className="btn btn-primary" onClick={() => setDeals((n) => n + 1)} title={`${cards.length.toLocaleString()} of ${rows.length.toLocaleString()} on the table`}>
                <CardsIcon /> Deal {next} more
              </button>
            )}
            <button type="button" className="btn btn-secondary" onClick={() => patch({ screen: 'rankings' })}>
              All {rows.length.toLocaleString()} ranked in {lg.name} →
            </button>
          </div>
        </>
      )}

      {!cardsUp && <FieldSize value={size} max={Math.min(GRAPH_MAX, metaRows(league, 'overall', megas).length)} onChange={setSize} />}
      {view === 'matrix' && <MetaMatrix league={league} refs={graph} shields={shields} done={sim.done} onOpen={setOpen} />}
      {view === 'web' && <MetaWeb league={league} refs={graph} shields={shields} done={sim.done} onOpen={setOpen} />}

      <TipLayer league={league} field={field} megas={megas} />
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
