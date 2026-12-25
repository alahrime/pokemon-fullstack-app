import { useCallback, useMemo, useState } from 'react';
import { useAppState } from '../state/AppState';
import { LEAGUE_BY_ID, parseRef, ratedFastIdx, speciesOf } from '../lib/data';
import { defaultSpreadFor } from '../lib/engine';
import { CATEGORIES, type CategoryId } from '../lib/scenarios';
import { eliteRoles, metaField, metaRows, pairRatings, hasPair, ratingAt, typeShare, SHIELD_VIEWS, type ShieldView } from '../lib/meta';
import { ENGINE_REV } from '../lib/rankings';
import { typeIconUrl } from '../lib/pokemonTypes';
import { CardsIcon, GridIcon, RoleIcon, ShieldIcon, WebIcon } from '../components/Icons';
import { SegButton, SegGroup } from '../components/Seg';
import { MetaCard } from '../components/meta/MetaCard';
import { MetaDossier } from '../components/meta/MetaDossier';
import { MetaMatrix } from '../components/meta/MetaMatrix';
import { MetaWeb } from '../components/meta/MetaWeb';
import { useMetaMatrix } from '../components/meta/useMetaMatrix';

type View = 'cards' | 'matrix' | 'web';
const VIEWS: { id: View; label: string; Icon: typeof GridIcon; blurb: string }[] = [
  { id: 'cards', label: 'Cards', Icon: CardsIcon, blurb: 'The ranking as a deck of cards, best first' },
  { id: 'matrix', label: 'Matrix', Icon: GridIcon, blurb: 'The head of the meta fought against itself' },
  { id: 'web', label: 'Counter web', Icon: WebIcon, blurb: 'Who answers whom: each Pokémon joined to its hardest counter' },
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
  /** The type under the pointer, lit in the makeup bar and its legend together. */
  const [hot, setHot] = useState<string | null>(null);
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
      <div className="meta-controls meta-plate">
        <div className="meta-control is-role">
          <span className="hud-label" aria-hidden="true">Role</span>
          <SegGroup className="seg-lit meta-roles" label="Role">
            {CATEGORIES.map((c) => (
              <SegButton key={c.id} active={cat === c.id} onClick={() => { setCat(c.id); setCount(DEAL); }} title={c.blurb}>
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
          <SegGroup className="seg-lit" label="Shields">
            {SHIELD_VIEWS.map((v) => {
              const spoken = v === 'avg' ? 'All: averaged over 0, 1 and 2 shields' : `${v} shield${v === 1 ? '' : 's'} each`;
              return (
                <SegButton key={String(v)} active={shields === v} onClick={() => setShields(v)} title={spoken} label={spoken}>
                  {v === 'avg' ? 'All' : (
                    <>
                      <span className={`meta-shields is-${v}`} aria-hidden="true"><ShieldIcon />{v === 2 && <ShieldIcon />}</span>
                      {v}
                    </>
                  )}
                </SegButton>
              );
            })}
          </SegGroup>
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
              {sim.ready ? `Live · ${field.length * (field.length - 1) / 2} matchups · rev ${ENGINE_REV(league)}` : 'Simulating the meta'}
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
              title={`${s.type} ${(s.share * 100).toFixed(1)}%`}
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
