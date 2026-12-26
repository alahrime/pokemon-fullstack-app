import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { displayName, movesFor, parseRef, speciesOf } from '../../lib/data';
import { buffLabel, chargeMoveStats, fastMoveCounts, fastMoveStats, isMega } from '../../lib/engine';
import { keyMatchups, pairRatings, roleProfile, SHIELD_VIEWS } from '../../lib/meta';
import { SHIELDS, toneOf } from '../../lib/matchupMatrix';
import { typeIconUrl } from '../../lib/pokemonTypes';
import { CATEGORY_BY_ID, type CategoryId } from '../../lib/scenarios';
import type { LeagueId } from '../../lib/types';
import { defenceOf, strongAgainst, TypeChips } from './TypeFacts';
import { buildDust, dustLabel } from '../../lib/dust';
import { Sprite } from '../Sprite';
import { ShieldPips } from './ShieldSeg';
import { fmt, verdictOf } from './metaText';

/**
 * One tooltip for the whole board.
 *
 * Anything carrying `data-tip` gets one, so a card with a dozen of them costs
 * no state and no listeners of its own. The attribute is a key, not the text:
 *   type|fire            a type, both ways
 *   share|fire           who on the page is that type
 *   type|fire|ghost,fire that type on a Pokémon, with its whole typing defending
 *   move|<ref>|<moveId>  a move as this Pokémon throws it
 *   role|<id>|<ref>      its place in a role
 *   dust|<ref>           what its build costs
 *   record|<ref>         its record at each shield count
 *   match|<ref>|<foe>    a matchup at each shield count; a fourth part, `named`, titles it with both sides
 *
 * Portalled to <body> because the cards are transformed and clipped. It is an
 * enhancement for a pointer or a keyboard: everything it says is on the page
 * in the dossier, which is what a tap opens.
 */
function content(key: string, league: LeagueId, field: readonly string[], shown: readonly string[], megas: boolean): ReactNode {
  const [kind, a, b, named] = key.split('|');
  if (kind === 'type') {
    const types = b?.split(',') ?? [a];
    const { weak, resist } = defenceOf(types);
    return (
      <>
        <Head icon={a} title={a} sub="type" />
        <TypeChips label="Hits hard" list={strongAgainst(a)} tone="good" />
        {types.length > 1 && <p className="tip-note">Defending as {types.join(' / ')}</p>}
        <TypeChips label="Weak to" list={weak} tone="bad" />
        <TypeChips label="Resists" list={resist} tone="good" />
      </>
    );
  }
  if (kind === 'share') {
    const of = shown.filter((r) => speciesOf(r)?.types.includes(a));
    return (
      <>
        <Head icon={a} title={a} sub={`${of.length} of the ${shown.length} below`} />
        {of.length > 0 ? (
          <div className="tip-mons">
            {of.map((r) => {
              const sp = speciesOf(r)!;
              return <Sprite key={r} sprite={sp.sprite} dex={sp.dex} size={miniSize(of.length)} shadow={parseRef(r).shadow} />;
            })}
          </div>
        ) : <p className="tip-note">None of the ones below. It is in the makeup from the top {field.length} Overall.</p>}
      </>
    );
  }
  if (kind === 'move') {
    const { id: _id, shadow } = parseRef(a);
    const sp = speciesOf(a);
    if (!sp) return null;
    const { fast, charges } = movesFor(sp, league, shadow);
    const stab = (m: { stab: number; power: number }) => (m.stab > 1 ? `${m.power} power × ${m.stab} same-type bonus` : `${m.power} power, no same-type bonus`);
    if (fast.id === b) {
      const s = fastMoveStats(fast);
      return (
        <>
          <Head icon={fast.type} title={fast.name} sub="fast move" />
          <Facts rows={[['Damage', fmt(s.damage)], ['Energy', `+${s.energyGain}`], ['Turns', `${s.turns}`], ['Damage / turn', s.dpt.toFixed(2)], ['Energy / turn', s.ept.toFixed(2)]]} />
          <p className="tip-note">{stab(fast)}</p>
        </>
      );
    }
    const c = charges.find((m) => m.id === b);
    if (!c) return null;
    const s = chargeMoveStats(c);
    const counts = fastMoveCounts(fast, c);
    return (
      <>
        <Head icon={c.type} title={c.name} sub="charged move" />
        <Facts rows={[['Damage', fmt(s.damage)], ['Energy', `${s.energy}`], ['Damage / energy', s.dpe.toFixed(2)], ...(c.buffs ? [['Effect', buffLabel(c)] as [string, string]] : [])]} />
        <p className="tip-note">{stab(c)}</p>
        {counts.length > 0 && <p className="tip-note">{counts.join(' - ')} {fast.name} to reach each throw. Leftover energy carries over.</p>}
      </>
    );
  }
  if (kind === 'dust') {
    const d = buildDust(a, league);
    const lvl = d.minLevel === d.maxLevel ? `${d.minLevel}` : `${d.minLevel} to ${d.maxLevel}`;
    return (
      <>
        <Head title="Stardust to build" sub={dustLabel(d)} />
        <Facts rows={[
          [`Level 1 to ${lvl}`, dustLabel({ min: d.min - d.secondMove, max: d.max - d.secondMove })],
          ...(d.secondMove ? [['Second charged move', `${d.secondMove / 1000}k`] as [string, string]] : []),
        ]} />
        <p className="tip-note">
          {d.min === d.max ? 'The same for every IV spread: it runs to level 50.' : 'Low IVs reach a higher level under the CP cap, so they cost more; 15/15/15 costs least.'}
          {parseRef(a).shadow && ' Shadows cost 20% more.'}
          {isMega(speciesOf(a)!) && ' Mega Energy is extra.'}
        </p>
      </>
    );
  }
  if (kind === 'role') {
    const r = roleProfile(league, b, megas)[a as CategoryId];
    const c = CATEGORY_BY_ID.get(a as CategoryId)!;
    return (
      <>
        <Head title={c.label} sub={r.rank <= 25 ? 'elite: top 25' : 'role'} />
        <Facts rows={[['Rank', `#${r.rank}`], ['Score', `${r.score}`]]} />
        <p className="tip-note">{c.blurb}</p>
      </>
    );
  }
  if (kind === 'record') {
    return (
      <>
        <Head title="Record" sub={`vs top ${field.length}`} />
        <Facts rows={SHIELD_VIEWS.map((v) => {
          const k = keyMatchups(league, a, field, v);
          return [v === 'avg' ? 'All, averaged' : `${v} shield${v === 1 ? '' : 's'}`, `${k.wins.length} – ${k.losses.length}`];
        })} />
      </>
    );
  }
  if (kind === 'match') {
    const rs = pairRatings(league, a, b);
    const flips = rs.some((r) => r > 500) && rs.some((r) => r < 500);
    return (
      <>
        <Head icon={speciesOf(b)?.types[0]} title={`${named ? `${displayName(a)} ` : ''}vs ${displayName(b)}`} sub={named ? undefined : speciesOf(b)?.types.join(' / ')} />
        <ul className="tip-match">
          {SHIELDS.map((n) => (
            <li key={n} className={`is-${toneOf(rs[n])}`}>
              <ShieldPips n={n} />
              <span className="tip-gauge"><span style={rs[n] >= 500 ? { left: '50%', width: `${(rs[n] - 500) / 10}%` } : { right: '50%', width: `${(500 - rs[n]) / 10}%` }} /></span>
              <b className="numeric">{rs[n]}</b>
              <span>{verdictOf(rs[n])}</span>
            </li>
          ))}
        </ul>
        {flips && <p className="tip-note is-flip">Shields decide this one.</p>}
      </>
    );
  }
  return null;
}

/** Large while there are few, smaller as more are dealt, so the whole preview always fits on screen. */
export const miniSize = (n: number) => (n <= 8 ? 48 : n <= 24 ? 40 : n <= 60 ? 32 : n <= 120 ? 26 : 20);

function Head({ icon, title, sub }: { icon?: string; title: string; sub?: string }) {
  return (
    <header className="tip-head">
      {icon && <img src={typeIconUrl(icon)} alt="" />}
      <b>{title}</b>
      {sub && <span>{sub}</span>}
    </header>
  );
}
function Facts({ rows }: { rows: [string, string][] }) {
  return <dl className="tip-facts">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="numeric">{v}</dd></div>)}</dl>;
}

/** `shown` is who is drawn on the page under the makeup bar right now. */
export function TipLayer({ league, field, shown, megas }: { league: LeagueId; field: readonly string[]; shown: readonly string[]; megas: boolean }) {
  const [tip, setTip] = useState<{ key: string; el: HTMLElement } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const at = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLElement>('[data-tip]') : null);
    const show = (el: HTMLElement | null) => setTip((prev) => (el === (prev?.el ?? null) && el?.dataset.tip === prev?.key ? prev : el ? { key: el.dataset.tip!, el } : null));
    const over = (e: PointerEvent) => show(at(e.target));
    const focus = (e: FocusEvent) => { if (e.target instanceof HTMLElement && e.target.dataset.tip && e.target.matches(':focus-visible')) show(e.target); };
    const hide = () => setTip(null);
    // A tap is a pointerover and then a click. A type's preview is only here, so the click must not take it away again.
    const click = (e: MouseEvent) => { if (!at(e.target)?.dataset.tip!.startsWith('share|')) hide(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') hide(); };
    document.addEventListener('pointerover', over);
    document.addEventListener('focusin', focus);
    document.addEventListener('focusout', hide);
    document.addEventListener('click', click);
    document.documentElement.addEventListener('pointerleave', hide);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('pointerover', over);
      document.removeEventListener('focusin', focus);
      document.removeEventListener('focusout', hide);
      document.removeEventListener('click', click);
      document.documentElement.removeEventListener('pointerleave', hide);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('keydown', key, true);
    };
  }, []);

  // Above its anchor, or below when there is no room; never past the viewport's edge.
  useLayoutEffect(() => {
    const node = box.current;
    if (!node || !tip) return;
    const r = tip.el.getBoundingClientRect();
    const w = node.offsetWidth;
    const h = node.offsetHeight;
    const above = r.top - h - 10 >= 8;
    const x = Math.max(8, Math.min(document.documentElement.clientWidth - w - 8, r.left + r.width / 2 - w / 2));
    node.style.left = `${x}px`;
    node.style.top = `${above ? r.top - h - 10 : Math.min(r.bottom + 10, window.innerHeight - h - 8)}px`;
    node.style.setProperty('--arrow', `${Math.max(12, Math.min(w - 12, r.left + r.width / 2 - x))}px`);
    node.classList.toggle('is-below', !above);
  }, [tip]);

  const body = tip && tip.el.isConnected ? content(tip.key, league, field, shown, megas) : null;
  if (!tip || !body) return null;
  return createPortal(<div ref={box} key={tip.key} className="tip" role="tooltip" data-kind={tip.key.split('|')[0]}>{body}</div>, document.body);
}
