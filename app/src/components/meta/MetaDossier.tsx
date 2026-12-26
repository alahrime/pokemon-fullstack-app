import { useLayoutEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { displayName, movesFor, parseRef, speciesOf } from '../../lib/data';
import { buffLabel, chargeMoveStats, defaultSpreadFor, fastMoveStats } from '../../lib/engine';
import { keyMatchups, roleProfile, type KeyMatchup, type ShieldView } from '../../lib/meta';
import { toneOf } from '../../lib/matchupMatrix';
import type { LeagueId } from '../../lib/types';
import { Sprite } from '../Sprite';
import { TypeBadge } from '../TypeBadge';
import { MoveCounts } from '../MoveCounts';
import { FlipIcon, SwordIcon, TableIcon } from '../Icons';
import { MoveRow } from './MetaCard';
import { ShieldSeg } from './ShieldSeg';
import { defenceOf, TypeChips } from './TypeFacts';
import { TypeScene } from './TypeScene';
import { verdictOf } from './metaText';
import { RoleRadar } from './RoleRadar';

/** One opponent in a key-wins or key-losses grid: who, how hard, and at which shield counts. */
function MatchupTile({ m, me, onPick }: { m: KeyMatchup; me: string; onPick: (ref: string) => void }) {
  const sp = speciesOf(m.ref);
  if (!sp) return null;
  const t = toneOf(m.rating);
  const flips = m.ratings.some((r) => r > 500) && m.ratings.some((r) => r < 500);
  return (
    <button
      type="button"
      className={`km-tile is-${t}`}
      onClick={() => onPick(m.ref)}
      data-tip={`match|${me}|${m.ref}`}
      aria-label={`${displayName(m.ref)}, meta rank ${m.metaRank}. ${m.ratings.map((r, i) => `${i} shield${i === 1 ? '' : 's'}: ${verdictOf(r)}`).join('. ')}`}
      style={{ ['--t1' as string]: `var(--type-${sp.types[0]})` }}
    >
      <span className="numeric km-meta">#{m.metaRank}</span>
      {flips && <span className="km-flip" aria-hidden="true"><FlipIcon size={12} /></span>}
      <Sprite sprite={sp.sprite} dex={sp.dex} size={52} shadow={parseRef(m.ref).shadow} />
      <span className="km-name">{displayName(m.ref)}</span>
      <span className="numeric km-rating">{m.rating}</span>
      <span className="km-pips" aria-hidden="true">
        {m.ratings.map((r, i) => (
          <span key={i} className={`numeric km-pip is-${toneOf(r)}`}>{i}</span>
        ))}
      </span>
    </button>
  );
}

function KeyGrid({ title, kind, me, list, onPick }: { title: string; kind: 'win' | 'loss'; me: string; list: KeyMatchup[]; onPick: (ref: string) => void }) {
  return (
    <section className={`km-group is-${kind}`}>
      <header className="km-head">
        <span className="hud-label">{title}</span>
        <span className="numeric km-count">{list.length}</span>
      </header>
      {list.length ? (
        <div className="km-grid">
          {list.map((m) => <MatchupTile key={m.ref} m={m} me={me} onPick={onPick} />)}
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
  megas,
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
  megas: boolean;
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
  const { weak, resist } = useMemo(() => defenceOf(sp?.types ?? []), [sp]);
  // Each stat against the field: how full its bar is, and where it places.
  const stats = useMemo(() => {
    const of = [...new Set([refId, ...field])].map((r) => defaultSpreadFor(r, league, true));
    const mine = defaultSpreadFor(refId, league, true);
    return ([['Attack', 'atk'], ['Defense', 'def'], ['HP', 'hp']] as const).map(([label, k]) => ({
      label, k, value: mine[k], share: mine[k] / Math.max(...of.map((s) => s[k])), place: 1 + of.filter((s) => s[k] > mine[k]).length, of: of.length,
    }));
  }, [refId, league, field]);
  const profile = useMemo(() => roleProfile(league, refId, megas), [league, refId, megas]);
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
              <TypeScene types={sp.types} />
              <Sprite sprite={sp.sprite} dex={sp.dex} size={120} shadow={shadow} sparkle />
            </span>
            <div className="min-w-0">
              <div className="hud-label">{overall.score > 0 ? `Overall #${overall.rank} · ${overall.score}` : 'Not ranked in this league'}</div>
              <h2 id="dossier-title" className="dossier-name">{displayName(refId)}</h2>
              <div className="flex gap-1 flex-wrap">{sp.types.map((t) => <TypeBadge key={t} type={t} />)}</div>
              <div className="numeric dossier-roll">
                <span>{spread.a}/{spread.d}/{spread.s}</span>
                <span>{spread.cp}<i>CP</i></span>
                <span>L{spread.lvl}</span>
                <span>{Math.round(spread.atk * spread.def * spread.hp / 1000).toLocaleString()}<i>SP</i></span>
              </div>
            </div>
          </div>
          <RoleRadar profile={profile} />
          <button ref={close} type="button" className="btn btn-secondary dossier-close" onClick={onClose} aria-label="Close">✕</button>
        </header>

        <div className="dossier-facts">
          <section aria-label="Moves">
            <span className="hud-label">Moves</span>
            <div className="mc-text dossier-moves">
              <MoveRow type={moves.fast.type} name={moves.fast.name} tip={`move|${refId}|${moves.fast.id}`} fast damage={fastMoveStats(moves.fast).damage} energy={`+${moves.fast.energyGain}`}>
                <span className="numeric mc-turns">{moves.fast.turns} turn{moves.fast.turns === 1 ? '' : 's'} · {fastMoveStats(moves.fast).ept.toFixed(1)} energy/turn</span>
              </MoveRow>
              {moves.charges.map((c) => (
                <MoveRow key={c.id} type={c.type} name={c.name} tip={`move|${refId}|${c.id}`} damage={chargeMoveStats(c).damage} energy={`${c.energy}`}>
                  <span className="dossier-move-side">
                    {c.buffs && <span className="dossier-buff">{buffLabel(c)}</span>}
                    <span className="numeric mc-turns">{chargeMoveStats(c).dpe.toFixed(2)} dmg/energy</span>
                    <MoveCounts fast={moves.fast} charge={c} plain />
                  </span>
                </MoveRow>
              ))}
            </div>
          </section>
          <section aria-label="Typing">
            <span className="hud-label">Typing</span>
            <TypeChips label="Weak to" list={weak} tone="bad" />
            <TypeChips label="Resists" list={resist} tone="good" />
          </section>
          <section aria-label="Battle stats">
            <span className="hud-label">Stats vs the field</span>
            <dl className="dossier-stats">
              {stats.map((s) => (
                <div key={s.k} className={`is-${s.k}`}>
                  <dt>{s.label}</dt>
                  <dd className="numeric">{s.k === 'hp' ? s.value : s.value.toFixed(1)}</dd>
                  <span className="dossier-stat-bar" aria-hidden="true"><span style={{ width: `${s.share * 100}%` }} /></span>
                  <dd className="numeric dossier-place">#{s.place} of {s.of}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>

        <div className="dossier-bar">
          <div className="meta-control">
            <span className="hud-label" aria-hidden="true">Shields</span>
            <ShieldSeg value={shields} onChange={onShields} tally={(v) => {
              const k = keyMatchups(league, refId, field, v);
              return { wins: k.wins.length, losses: k.losses.length };
            }} />
          </div>
          <div className="dossier-tally numeric" aria-label="Record against the field">
            <b className="is-win">{km.wins.length}W</b>
            <b className="is-loss">{km.losses.length}L</b>
            {km.draws > 0 && <b>{km.draws}D</b>}
            <span className="text-faint">vs top {field.length}</span>
          </div>
          <div className="dossier-actions">
            <button type="button" className="btn btn-secondary" onClick={() => onReport(refId)}><TableIcon /> Full report</button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!top}
              onClick={() => top && onBattle(refId, top)}
              title="Open the battle simulator on this matchup"
            >
              <SwordIcon /> Simulate vs {top ? displayName(top) : '—'}
            </button>
          </div>
        </div>

        <div className="dossier-body">
          <KeyGrid title="Key wins" kind="win" me={refId} list={km.wins} onPick={onPick} />
          <KeyGrid title="Key losses" kind="loss" me={refId} list={km.losses} onPick={onPick} />
        </div>
        <p className="dossier-foot text-faint">
          Rated set at the default roll, fought at 0, 1 and 2 shields: the three numbered pips. The turning arrows mark a result that shields change. Tap any opponent to walk the field from it.
        </p>
      </div>
    </div>,
    document.body,
  );
}
