import { useCallback, useMemo, useState } from 'react';
import { useAppState } from '../state/AppState';
import { LEAGUE_BY_ID, parseRef, ratedFastIdx, speciesOf } from '../lib/data';
import { defaultSpreadFor } from '../lib/engine';
import { CATEGORIES, CATEGORY_MARK, type CategoryId } from '../lib/scenarios';
import { eliteRoles, metaField, metaRows, pairRatings, hasPair, ratingAt, typeShare, shieldLabel, SHIELD_VIEWS, type ShieldView } from '../lib/meta';
import { ENGINE_REV } from '../lib/rankings';
import { typeIconUrl } from '../lib/pokemonTypes';
import { SegButton, SegGroup } from '../components/Seg';
import { MetaCard } from '../components/meta/MetaCard';
import { MetaDossier } from '../components/meta/MetaDossier';
import { MetaMatrix } from '../components/meta/MetaMatrix';
import { MetaWeb } from '../components/meta/MetaWeb';
import { useMetaMatrix } from '../components/meta/useMetaMatrix';

type View = 'cards' | 'matrix' | 'web';
const VIEWS: { id: View; label: string; glyph: string; blurb: string }[] = [
  { id: 'cards', label: 'Cards', glyph: '▦', blurb: 'The ranking as a deck of cards, best first' },
  { id: 'matrix', label: 'Matrix', glyph: '▩', blurb: 'The head of the meta fought against itself' },
  { id: 'web', label: 'Counter web', glyph: '✳', blurb: 'Who answers whom: each Pokémon joined to its hardest counter' },
];

/** Cards dealt at first, and per "show more". */
const DEAL = 24;
const MAX_CARDS = 96;
/** The matrix and the web stay legible at this many. */
const GRAPH_N = 24;

/**
 * The live rankings board — the bulk of the landing page.
 *
 * Lazily loaded on its own: it reads rankings.json through lib/meta, and the
 * entry chunk (which the landing hero is in) must not carry that artefact.
 */
export default function MetaBoard() {
  const { state, patch } = useAppState();
  const league = state.league;
  const [cat, setCat] = useState<CategoryId>('overall');
  const [view, setView] = useState<View>('cards');
  const [shields, setShields] = useState<ShieldView>('avg');
  const [count, setCount] = useState(DEAL);
  // Held with its league, so switching league closes a dossier rather than re-reading it in a league it is not in.
  const [opened, setOpened] = useState<{ league: string; ref: string } | null>(null);
  const open = opened?.league === league ? opened.ref : null;
  const setOpen = useCallback((ref: string | null) => setOpened(ref ? { league, ref } : null), [league]);

  const rows = useMemo(() => metaRows(league, cat), [league, cat]);
  const field = useMemo(() => metaField(league), [league]);
  const cards = rows.slice(0, count);
  const cardRefs = useMemo(() => cards.map((r) => r.ref), [cards]);
  const simRows = useMemo(() => [...new Set([...field, ...cardRefs])], [field, cardRefs]);
  const sim = useMetaMatrix(league, simRows, field);
  const graph = field.slice(0, GRAPH_N);
  const share = useMemo(() => typeShare(field, (r) => speciesOf(r)?.types ?? []), [field]);
  const category = CATEGORIES.find((c) => c.id === cat)!;

  const recordOf = (ref: string) => {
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
  };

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
  const podium = view === 'cards' ? cards.slice(0, 3) : [];
  const rest = view === 'cards' ? cards.slice(3) : [];

  return (
    <section className="meta-board" aria-label={`${lg.name} live rankings`}>
      <div className="meta-controls">
        <div className="meta-control">
          <span className="hud-label">Role</span>
          <SegGroup className="meta-roles">
            {CATEGORIES.map((c) => (
              <SegButton key={c.id} active={cat === c.id} onClick={() => { setCat(c.id); setCount(DEAL); }} title={c.blurb}>
                <span className="cat-mark" aria-hidden="true">{CATEGORY_MARK[c.id]}</span>
                {c.label}
              </SegButton>
            ))}
          </SegGroup>
        </div>
        <div className="meta-control">
          <span className="hud-label">View</span>
          <SegGroup>
            {VIEWS.map((v) => (
              <SegButton key={v.id} active={view === v.id} onClick={() => setView(v.id)} title={v.blurb}>
                <span aria-hidden="true">{v.glyph}</span> {v.label}
              </SegButton>
            ))}
          </SegGroup>
        </div>
        <div className="meta-control">
          <span className="hud-label">Shields</span>
          <SegGroup>
            {SHIELD_VIEWS.map((v) => (
              <SegButton key={String(v)} active={shields === v} onClick={() => setShields(v)} title={v === 'avg' ? 'Averaged over 0, 1 and 2 shields' : `${v} shield${v === 1 ? '' : 's'} each`}>
                {shieldLabel(v)}
              </SegButton>
            ))}
          </SegGroup>
        </div>
        <div className={`meta-sim${sim.ready ? ' is-ready' : ''}`} role="status" aria-live="polite">
          <span className="meta-sim-dot" aria-hidden="true" />
          <span className="hud-label">
            {sim.ready ? `Live · ${field.length * (field.length - 1) / 2} matchups · rev ${ENGINE_REV(league)}` : `Simulating the meta · ${Math.round(sim.progress * 100)}%`}
          </span>
          <span className="meta-sim-bar" aria-hidden="true"><span style={{ width: `${sim.progress * 100}%` }} /></span>
        </div>
      </div>

      {/* What the head of the format is made of, weighted toward the top. */}
      <div className="meta-share" aria-label="Type share of the top of the meta">
        <span className="hud-label">Meta makeup · top {field.length}</span>
        <div className="meta-share-bar">
          {share.map((s) => (
            <span key={s.type} className="meta-share-seg" style={{ flexGrow: s.share, background: `var(--type-${s.type})` }} title={`${s.type} ${(s.share * 100).toFixed(1)}%`}>
              {s.share > 0.045 && <img src={typeIconUrl(s.type)} alt="" aria-hidden="true" />}
            </span>
          ))}
        </div>
        <div className="meta-share-legend">
          {share.slice(0, 6).map((s) => (
            <span key={s.type} className="meta-share-key">
              <i style={{ background: `var(--type-${s.type})` }} />
              {s.type}
              <b className="numeric">{(s.share * 100).toFixed(0)}%</b>
            </span>
          ))}
        </div>
      </div>

      {view === 'cards' && (
        <>
          <p className="meta-blurb text-muted">{category.blurb}</p>
          <ol className="meta-podium" aria-label="Top three">
            {podium.map((r, i) => (
              <li key={r.ref}>
                <MetaCard hero refId={r.ref} league={league} rank={i + 1} score={r.score} cat={cat} elite={eliteRoles(league, r.ref)} record={recordOf(r.ref)} selected={open === r.ref} onOpen={() => setOpen(r.ref)} />
              </li>
            ))}
          </ol>
          <ol className="meta-grid" start={4} key={`${league}-${cat}`}>
            {rest.map((r, i) => (
              <li key={r.ref} style={{ ['--i' as string]: Math.min(i, 20) }}>
                <MetaCard refId={r.ref} league={league} rank={i + 4} score={r.score} cat={cat} elite={eliteRoles(league, r.ref)} record={recordOf(r.ref)} selected={open === r.ref} onOpen={() => setOpen(r.ref)} />
              </li>
            ))}
          </ol>
          <div className="meta-more">
            {count < Math.min(MAX_CARDS, rows.length) && (
              <button type="button" className="btn" onClick={() => setCount((n) => Math.min(MAX_CARDS, n + DEAL))}>
                Deal {DEAL} more
              </button>
            )}
            <button type="button" className="btn btn-ghost" onClick={() => patch({ screen: 'rankings' })}>
              All {rows.length.toLocaleString()} ranked in {lg.name} →
            </button>
          </div>
        </>
      )}

      {view === 'matrix' && <MetaMatrix league={league} refs={graph} shields={shields} done={sim.done} onOpen={setOpen} />}
      {view === 'web' && <MetaWeb league={league} refs={graph} shields={shields} done={sim.done} onOpen={setOpen} />}

      {open && (
        <MetaDossier
          refId={open}
          league={league}
          field={field}
          shields={shields}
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
