import { useCallback, useMemo, useRef } from 'react';
import { displayName, movesFor, parseRef, speciesOf } from '../../lib/data';
import { defaultSpreadFor } from '../../lib/engine';
import { moveTypeStyle, typeIconUrl } from '../../lib/pokemonTypes';
import { CATEGORY_BY_ID, CATEGORY_MARK } from '../../lib/scenarios';
import { ROLE_IDS } from '../../lib/meta';
import type { CategoryId } from '../../lib/scenarios';
import type { LeagueId } from '../../lib/types';
import { Sprite } from '../Sprite';
import { MoveCounts } from '../MoveCounts';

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
 */
export function MetaCard({
  refId,
  league,
  rank,
  score,
  cat,
  elite,
  record,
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
  /** Roles within the head of their category; lit on the star row. */
  elite: readonly CategoryId[];
  /** Wins and losses against the meta field, once simulated. */
  record: { wins: number; losses: number; of: number } | null;
  hero?: boolean;
  selected?: boolean;
  onOpen: () => void;
}) {
  const el = useRef<HTMLButtonElement>(null);
  const sp = speciesOf(refId);
  const { shadow } = parseRef(refId);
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
      onClick={onOpen}
      aria-label={`#${rank} ${name}, ${CATEGORY_BY_ID.get(cat)!.label} ${score} — open its matchups`}
    >
      <span className="mc-foil" aria-hidden="true" />
      <span className="mc-inner">
        <span className="mc-banner">
          <span className="numeric mc-rank">#{rank}</span>
          <span className="mc-name">{name}</span>
          <img className="mc-attr" src={typeIconUrl(t1)} alt="" aria-hidden="true" loading="lazy" />
        </span>

        <span className="mc-stars" aria-label={elite.length ? `Elite in ${elite.map((e) => CATEGORY_BY_ID.get(e)!.label).join(', ')}` : 'No elite roles'}>
          {ROLE_IDS.map((id) => (
            <span key={id} className={`mc-star${elite.includes(id) ? ' is-lit' : ''}`} title={CATEGORY_BY_ID.get(id)!.label} aria-hidden="true">
              {CATEGORY_MARK[id]}
            </span>
          ))}
        </span>

        <span className="mc-art">
          <span className="mc-art-rays" aria-hidden="true" />
          <Sprite sprite={sp.sprite} dex={sp.dex} size={hero ? 132 : 96} shadow={shadow} className="mc-sprite" />
          {record && (
            <span className="numeric mc-record" title={`Against the top ${record.of + 1} at 0, 1 and 2 shields averaged`}>
              <b className="is-win">{record.wins}</b>
              <i>–</i>
              <b className="is-loss">{record.losses}</b>
            </span>
          )}
        </span>

        <span className="mc-typeline">
          [{sp.types.map((t) => t[0].toUpperCase() + t.slice(1)).join(' / ')}
          {shadow ? ' / Shadow' : ''}]
        </span>

        <span className="mc-text">
          <span className="pc-move pc-move-fast" style={moveTypeStyle(moves.fast.type)}>
            <span className="pc-move-name">{moves.fast.name}</span>
          </span>
          {moves.charges.map((c) => (
            <span className="pc-move" key={c.id} style={moveTypeStyle(c.type)}>
              <span className="pc-move-name">{c.name}</span>
              <MoveCounts fast={moves.fast} charge={c} />
            </span>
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
            <i className="ml-2">IV</i>
            {spread.a}/{spread.d}/{spread.s}
          </span>
        </span>
      </span>
    </button>
  );
}
