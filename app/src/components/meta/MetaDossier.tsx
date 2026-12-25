import { useLayoutEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { SegButton, SegGroup } from '../Seg';
import { displayName, movesFor, parseRef, speciesOf } from '../../lib/data';
import { defaultSpreadFor } from '../../lib/engine';
import { keyMatchups, roleProfile, shieldLabel, SHIELD_VIEWS, type KeyMatchup, type ShieldView } from '../../lib/meta';
import { toneOf } from '../../lib/matchupMatrix';
import { moveTypeStyle } from '../../lib/pokemonTypes';
import type { LeagueId } from '../../lib/types';
import { Sprite } from '../Sprite';
import { TypeBadge } from '../TypeBadge';
import { MoveCounts } from '../MoveCounts';
import { RoleRadar } from './RoleRadar';

/** One opponent in a key-wins or key-losses grid: who, how hard, and at which shield counts. */
function MatchupTile({ m, onPick }: { m: KeyMatchup; onPick: (ref: string) => void }) {
  const sp = speciesOf(m.ref);
  if (!sp) return null;
  const t = toneOf(m.rating);
  return (
    <button
      type="button"
      className={`km-tile is-${t}`}
      onClick={() => onPick(m.ref)}
      title={`${displayName(m.ref)} — ${m.ratings.map((r, i) => `${i}S ${r}`).join(' · ')}`}
      style={{ ['--t1' as string]: `var(--type-${sp.types[0]})` }}
    >
      <span className="numeric km-meta">#{m.metaRank}</span>
      <Sprite sprite={sp.sprite} dex={sp.dex} size={52} shadow={parseRef(m.ref).shadow} />
      <span className="km-name">{displayName(m.ref)}</span>
      <span className="numeric km-rating">{m.rating}</span>
      <span className="km-pips" aria-hidden="true">
        {m.ratings.map((r, i) => (
          <span key={i} className={`km-pip is-${toneOf(r)}`} />
        ))}
      </span>
    </button>
  );
}

function KeyGrid({ title, kind, list, onPick }: { title: string; kind: 'win' | 'loss'; list: KeyMatchup[]; onPick: (ref: string) => void }) {
  return (
    <section className={`km-group is-${kind}`}>
      <header className="km-head">
        <span className="hud-label">{title}</span>
        <span className="numeric km-count">{list.length}</span>
      </header>
      {list.length ? (
        <div className="km-grid">
          {list.map((m) => <MatchupTile key={m.ref} m={m} onPick={onPick} />)}
        </div>
      ) : (
        <p className="text-faint text-sm">None in the field at this shield count.</p>
      )}
    </section>
  );
}

/**
 * A meta Pokémon opened up: the big card, its role hexagon, and every member of
 * the field it beats and loses to — the whole grid, not a top five.
 *
 * Overlaid rather than expanded inline, so opening one never reflows the board
 * beneath it. Clicking any opponent in either grid re-centres the dossier on
 * that opponent, which makes the field walkable: who beats my pick, and who
 * beats *that*.
 */
export function MetaDossier({
  refId,
  league,
  field,
  shields,
  onShields,
  onPick,
  onClose,
  onReport,
  onBattle,
}: {
  refId: string;
  league: LeagueId;
  field: readonly string[];
  shields: ShieldView;
  onShields: (v: ShieldView) => void;
  onPick: (ref: string) => void;
  onClose: () => void;
  onReport: (ref: string) => void;
  onBattle: (a: string, b: string) => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const sp = speciesOf(refId);
  const { shadow } = parseRef(refId);
  const profile = useMemo(() => roleProfile(league, refId), [league, refId]);
  const km = useMemo(() => keyMatchups(league, refId, field, shields), [league, refId, field, shields]);
  const moves = useMemo(() => (sp ? movesFor(sp, league, shadow) : null), [sp, league, shadow]);
  const spread = useMemo(() => (sp ? defaultSpreadFor(refId, league, true) : null), [sp, refId, league]);

  useLayoutEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    close.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [onClose]);

  if (!sp || !spread || !moves) return null;
  const t1 = sp.types[0];
  const t2 = sp.types[1] ?? t1;
  const overall = profile.overall;
  const top = km.losses[0]?.ref ?? km.wins[0]?.ref ?? null;

  // Portalled to <body>: the screen container is transformed (its enter
  // animation), which would make this fixed overlay position against it and
  // sit under the nav.
  return createPortal(
    <div className="modal-scrim dossier-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div
        ref={panel}
        className="dossier"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dossier-title"
        style={{ ['--t1' as string]: `var(--type-${t1})`, ['--t2' as string]: `var(--type-${t2})` }}
      >
        <header className="dossier-head">
          <div className="dossier-id">
            <span className="dossier-art">
              <span className="mc-art-rays" aria-hidden="true" />
              <Sprite sprite={sp.sprite} dex={sp.dex} size={120} shadow={shadow} sparkle />
            </span>
            <div className="min-w-0">
              <div className="hud-label">Overall #{overall.rank} · {overall.score}</div>
              <h2 id="dossier-title" className="dossier-name">{displayName(refId)}</h2>
              <div className="flex gap-1 flex-wrap">{sp.types.map((t) => <TypeBadge key={t} type={t} />)}</div>
              <div className="numeric dossier-roll">
                <span>{spread.a}/{spread.d}/{spread.s}</span>
                <span>{spread.cp}<i>CP</i></span>
                <span>L{spread.lvl}</span>
                <span>{Math.round(spread.atk * spread.def * spread.hp / 1000).toLocaleString()}<i>SP</i></span>
              </div>
              <div className="pc-moves dossier-moves">
                <span className="pc-move pc-move-fast" style={moveTypeStyle(moves.fast.type)}>
                  <span className="pc-move-name">{moves.fast.name}</span>
                  <span className="pc-move-denom">to charge ↓</span>
                </span>
                {moves.charges.map((c) => (
                  <span className="pc-move" key={c.id} style={moveTypeStyle(c.type)}>
                    <span className="pc-move-name">{c.name}</span>
                    <MoveCounts fast={moves.fast} charge={c} />
                  </span>
                ))}
              </div>
            </div>
          </div>
          <RoleRadar profile={profile} />
          <button ref={close} type="button" className="btn btn-ghost dossier-close" onClick={onClose} aria-label="Close">✕</button>
        </header>

        <div className="dossier-bar">
          <SegGroup>
            {SHIELD_VIEWS.map((v) => (
              <SegButton key={String(v)} active={shields === v} onClick={() => onShields(v)} title={v === 'avg' ? 'Averaged over 0, 1 and 2 shields' : `${v} shield${v === 1 ? '' : 's'} each`}>
                {shieldLabel(v)}
              </SegButton>
            ))}
          </SegGroup>
          <div className="dossier-tally numeric" aria-label="Record against the field">
            <b className="is-win">{km.wins.length}W</b>
            <b className="is-loss">{km.losses.length}L</b>
            {km.draws > 0 && <b>{km.draws}D</b>}
            <span className="text-faint">vs top {field.length}</span>
          </div>
          <div className="dossier-actions">
            <button type="button" className="btn btn-sm" onClick={() => onReport(refId)}>Full report →</button>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              disabled={!top}
              onClick={() => top && onBattle(refId, top)}
              title="Open the battle simulator on this matchup"
            >
              Simulate vs {top ? displayName(top) : '—'}
            </button>
          </div>
        </div>

        <div className="dossier-body">
          <KeyGrid title="Key wins" kind="win" list={km.wins} onPick={onPick} />
          <KeyGrid title="Key losses" kind="loss" list={km.losses} onPick={onPick} />
        </div>
        <p className="dossier-foot text-faint">
          Rated set at the default roll, fought at 0, 1 and 2 shields — pips left to right. Tap any opponent to walk the field from it.
        </p>
      </div>
    </div>,
    document.body,
  );
}
