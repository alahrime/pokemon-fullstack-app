import { memo, useCallback, useMemo, useRef, type ReactNode } from 'react';
import { displayName, movesFor, parseRef, speciesOf } from '../../lib/data';
import { chargeMoveStats, defaultSpreadFor, fastMoveStats } from '../../lib/engine';
import { moveTypeStyle, typeIconUrl } from '../../lib/pokemonTypes';
import { CATEGORY_BY_ID } from '../../lib/scenarios';
import { ROLE_IDS, eliteRoles } from '../../lib/meta';
import type { CategoryId } from '../../lib/scenarios';
import type { LeagueId } from '../../lib/types';
import { Sprite } from '../Sprite';
import { buildDust, dustLabel } from '../../lib/dust';
import { MoveCounts } from '../MoveCounts';
import { RoleIcon, SwordIcon } from '../Icons';
import { TypeScene } from './TypeScene';
import { fmt } from './metaText';

/**
 * A top-ranked Pokémon as a collectible card.
 *
 * The grammar is borrowed from the trading-card games rather than from a table
 * row: a frame in the Pokémon's own type colours (so a Steel/Fairy and a
 * Water/Ground read apart across the room), a name banner with the type disc
 * where a card's attribute sits, a row of role marks where the level stars go
 * — lit for every role it is elite in — an art window, a bracketed type line,
 * the moveset as the card's text box, and the score and roll as the footer
 * line a card puts its ATK/DEF on.
 *
 * Everything is read from the same calls the ranking used (`defaultSpreadFor`,
 * `movesFor`), so the card cannot describe a build that did not earn its place.
 * Pointer position travels as CSS variables, off the React path, for the foil.
 *
 * Memoised on its values: the whole ranking can be on the table, and the board
 * re-renders several times a second while matchups are being fought.
 */
export const MetaCard = memo(function MetaCard({
  refId,
  league,
  rank,
  score,
  cat,
  record,
  megas = false,
  hero = false,
  selected = false,
  onOpen,
}: {
  refId: string;
  league: LeagueId;
  /** 1-based position in the ordering shown. */
  rank: number;
  score: number;
  cat: CategoryId;
  /** Wins and losses against the meta field, once simulated. */
  record: { wins: number; losses: number; of: number } | null;
  /** Whether the ranking its roles are placed in counts Megas. */
  megas?: boolean;
  hero?: boolean;
  selected?: boolean;
  onOpen: (ref: string) => void;
}) {
  const el = useRef<HTMLButtonElement>(null);
  const sp = speciesOf(refId);
  const { shadow } = parseRef(refId);
  // Roles within the head of their category; lit on the star row.
  const elite = useMemo(() => eliteRoles(league, refId, megas), [league, refId, megas]);
  const moves = useMemo(() => (sp ? movesFor(sp, league, shadow) : null), [sp, league, shadow]);
  const spread = useMemo(() => (sp ? defaultSpreadFor(refId, league, true) : null), [sp, refId, league]);

  const onMove = useCallback((e: React.PointerEvent<HTMLButtonElement>) => {
    const node = el.current;
    if (!node) return;
    const r = node.getBoundingClientRect();
    node.style.setProperty('--mx', String((e.clientX - r.left) / r.width));
    node.style.setProperty('--my', String((e.clientY - r.top) / r.height));
  }, []);
  const onLeave = useCallback(() => {
    el.current?.style.setProperty('--mx', '0.5');
    el.current?.style.setProperty('--my', '0.5');
  }, []);

  if (!sp || !spread || !moves) return null;
  const t1 = sp.types[0];
  const t2 = sp.types[1] ?? sp.types[0];
  const podium = rank <= 3 ? ` is-podium is-p${rank}` : '';
  const name = displayName(refId);

  return (
    <button
      ref={el}
      type="button"
      className={`mc${hero ? ' is-hero' : ''}${podium}${selected ? ' is-selected' : ''}`}
      data-ref={refId}
      style={{ ['--t1' as string]: `var(--type-${t1})`, ['--t2' as string]: `var(--type-${t2})` }}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      onClick={() => onOpen(refId)}
      aria-label={`#${rank} ${name}, ${CATEGORY_BY_ID.get(cat)!.label} ${score} — open its matchups`}
    >
      <span className="mc-foil" aria-hidden="true" />
      <span className="mc-inner">
        <span className="mc-banner">
          <span className="numeric mc-rank">#{rank}</span>
          <span className={`mc-name${name.length > 24 ? ' is-long is-longest' : name.length > 13 ? ' is-long' : ''}`}>{name}</span>
          {sp.types.map((t) => (
            <img key={t} className="mc-attr" src={typeIconUrl(t)} alt="" aria-hidden="true" loading="lazy" data-tip={`type|${t}|${sp.types.join(',')}`} />
          ))}
        </span>

        <span className="mc-stars" aria-label={elite.length ? `Elite in ${elite.map((e) => CATEGORY_BY_ID.get(e)!.label).join(', ')}` : 'No elite roles'}>
          {ROLE_IDS.map((id) => (
            <span key={id} className={`mc-star${elite.includes(id) ? ' is-lit' : ''}`} data-tip={`role|${id}|${refId}`} aria-hidden="true">
              <RoleIcon id={id} size={11} />
            </span>
          ))}
        </span>

        <span className="mc-art">
          <TypeScene types={sp.types} />
          <Sprite sprite={sp.sprite} dex={sp.dex} size={hero ? 132 : 96} shadow={shadow} className="mc-sprite" />
          {record && (
            <span className="numeric mc-record" data-tip={`record|${refId}`}>
              <b className="is-win">{record.wins}</b>
              <i>–</i>
              <b className="is-loss">{record.losses}</b>
            </span>
          )}
        </span>

        <span className="mc-typeline">
          [{sp.types.map((t, i) => (
            <span key={t}>{i > 0 && ' / '}<span className="mc-type" data-tip={`type|${t}|${sp.types.join(',')}`}>{t}</span></span>
          ))}
          {shadow ? ' / Shadow' : ''}]
        </span>

        <span className="mc-text">
          <MoveRow type={moves.fast.type} name={moves.fast.name} tip={`move|${refId}|${moves.fast.id}`} fast damage={fastMoveStats(moves.fast).damage} energy={`+${moves.fast.energyGain}`}>
            <span className="numeric mc-turns">{moves.fast.turns} turn{moves.fast.turns === 1 ? '' : 's'}</span>
          </MoveRow>
          {moves.charges.map((c) => (
            <MoveRow key={c.id} type={c.type} name={c.name} tip={`move|${refId}|${c.id}`} damage={chargeMoveStats(c).damage} energy={`${c.energy}`}>
              <MoveCounts fast={moves.fast} charge={c} plain />
            </MoveRow>
          ))}
        </span>

        <span className="mc-foot numeric">
          <span className="mc-score">
            <i>{CATEGORY_BY_ID.get(cat)!.label}</i>
            {score}
          </span>
          <span className="mc-roll">
            <i>CP</i>
            {spread.cp}
            <span className="mc-dust" data-tip={`dust|${refId}`}>
              <span aria-hidden="true">✨</span>
              {dustLabel(buildDust(refId, league))}
              <span className="sr-only"> stardust to build</span>
            </span>
          </span>
        </span>
      </span>
    </button>
  );
}, (a, b) =>
  a.refId === b.refId && a.league === b.league && a.rank === b.rank && a.score === b.score && a.cat === b.cat && a.megas === b.megas && a.hero === b.hero
  && a.selected === b.selected && a.onOpen === b.onOpen && a.record?.wins === b.record?.wins && a.record?.losses === b.record?.losses);

/** A move in two lines: its name and pace, then what it deals and what it costs (or, for a fast move, banks). */
export function MoveRow({ type, name, tip, damage, energy, fast = false, children }: {
  type: string;
  name: string;
  tip: string;
  damage: number;
  energy: string;
  fast?: boolean;
  children?: ReactNode;
}) {
  return (
    <span className={`pc-move mc-move${fast ? ' pc-move-fast' : ''}`} style={moveTypeStyle(type)} data-tip={tip}>
      <img src={typeIconUrl(type)} alt="" loading="lazy" />
      <span className={`pc-move-name${name.length > 14 ? ' is-long' : ''}`}>{name}</span>
      {children}
      <span className="numeric mc-move-stats">
        <span><SwordIcon size={11} /><b>{fmt(damage)}</b> dmg</span>
        <span><RoleIcon id="chargers" size={10} /><b>{energy}</b> energy</span>
      </span>
    </span>
  );
}
