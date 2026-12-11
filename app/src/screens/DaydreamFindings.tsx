import { useState } from 'react';
import raw from '../data/daydream-search.json';
import { Sprite } from '../components/Sprite';
import { displayName, parseRef, speciesOf } from '../lib/data';

/**
 * The Daydream Destinations team search, round by round: a frozen record of its findings.
 *
 * Every figure comes from daydream-search.json, exported from the search's round outputs when it was stopped after
 * round 2 (December 2026). The search code and raw data were removed afterwards, so this file is the whole record and
 * is not regenerated; nothing in it is typed by hand.
 *
 * The method is an exhaustive double oracle: each round solves the equilibrium of a pool of teams, then plays EVERY
 * legal team of 3 (every lead, full 3v3) against that equilibrium. Teams that beat it join the pool; the search has
 * converged when no legal team averages more than the stop line against the mix.
 */

type Team = string[];
type TopRow = { team: Team; value: number; win: number; worst: number };
type Six = { six: Team; pickWin: number; pickValue: number; worst: number; depth: number; triples: { team: Team; win: number }[] };
type Round = {
  round: number; columns: number; newColumns: number; field: { team: Team; share: number }[];
  bestValue: number; above515: number; above52: number; converged: boolean;
  poolTeams: number | null; poolGames: number | null; edge: number | null; top: TopRow[]; sixes: Six[];
};
type Data = {
  meta: { season: string; source: string; rules: string[]; pieces: number; teams: number; games: number; stop: number };
  moveChanges: { move: string; type: string; changes: string[]; fast: boolean }[];
  learnsets: { species: string; moves: string[]; inPool: boolean }[];
  movers: { species: string; from: number; to: number }[];
  rounds: Round[];
  moves: Record<string, string[]>;
};
const D = raw as Data;
const STOP = D.meta.stop;

const pct = (x: number, d = 0) => `${(x * 100).toFixed(d)}%`;
/** `dunsparce#ROLLOUT` → "Dunsparce · Rollout"; plain refs use the app's display name. */
function ddPieceName(ref: string) {
  const [base, fast] = ref.split('#');
  return fast ? `${displayName(base)} · ${fast.charAt(0)}${fast.slice(1).toLowerCase()}` : displayName(base);
}
const teamName = (t: Team) => t.map(ddPieceName).join(' / ');
const movesOf = (ref: string) => (D.moves[ref] ? `${ddPieceName(ref)}: ${D.moves[ref].join(' / ')}` : ddPieceName(ref));

function Mon({ refId, size = 24 }: { refId: string; size?: number }) {
  const base = refId.split('#')[0], sp = speciesOf(base);
  if (!sp) return null;
  return (
    <span className="flex-none inline-grid place-items-center" title={movesOf(refId)}>
      <Sprite sprite={sp.sprite} dex={sp.dex} size={size} shadow={parseRef(base).shadow} />
    </span>
  );
}
const TeamMons = ({ t }: { t: Team }) => <span className="ts-mons">{t.map((p) => <Mon key={p} refId={p} />)}</span>;

function Stat({ label, value, note, warn }: { label: string; value: string; note: string; warn?: boolean }) {
  return (
    <div className="diag-stat">
      <span className="hud-label">{label}</span>
      <span className={`numeric diag-stat-value${warn ? ' is-warn' : ''}`}>{value}</span>
      <span className="diag-stat-note">{note}</span>
    </div>
  );
}

type View = `r${number}` | 'season';

export function DaydreamFindings() {
  const last = D.rounds[D.rounds.length - 1];
  const [view, setView] = useState<View>(`r${last.round}`);
  const round = view === 'season' ? null : D.rounds.find((r) => `r${r.round}` === view) ?? last;
  return (
    <>
      <section className="panel panel-strong diag-headline">
        <Stat label="Teams swept" value={D.meta.teams.toLocaleString()}
          note={`every legal team of 3 from ${D.meta.pieces} Pokémon, each on all three leads, every round`} />
        <Stat label="Full 3v3 games" value={`${(D.meta.games / 1e6).toFixed(1)}M`}
          note="HP, energy and shields carried between fights; lead and switch plans solved as a mixed strategy" />
        <Stat label="Sweeps done" value={`${D.rounds.length}`}
          note={`latest equilibrium fields ${last.field.length} strategies, from ${last.columns} swept columns`} />
        <Stat label="Best team vs the mix" value={pct(last.bestValue, 1)} warn={!last.converged}
          note={last.converged ? `no legal team clears the ${pct(STOP, 1)} stop line: converged`
            : `${last.above515.toLocaleString()} teams still clear the ${pct(STOP, 1)} stop line: stopped after round ${last.round}, short of convergence`} />
      </section>

      <p className="text-muted diag-read">
        <strong>{D.meta.season}.</strong> {D.meta.rules.join(' · ')}. Moves from {D.meta.source}. Each round solves the
        equilibrium of a pool of teams, then plays every legal team against it; teams that beat it join the pool. The search
        was stopped after round {last.round} to save compute, with the best team {pct(last.bestValue - 0.5, 1).replace('%', ' points')} above an even
        score against the mix: close to an equilibrium, so read the last round as the meta to prepare for, give or take.
      </p>

      <section className="panel mb-4">
        <div className="hud-label">Round</div>
        <div className="ts-phases" role="tablist">
          {D.rounds.map((r) => (
            <button key={r.round} type="button" role="tab" aria-selected={view === `r${r.round}`}
              className={`chip-btn${view === `r${r.round}` ? ' is-active' : ''}`} onClick={() => setView(`r${r.round}`)}>
              Round {r.round}{r.converged ? ' ✓' : ''}
            </button>
          ))}
          <button type="button" role="tab" aria-selected={view === 'season'}
            className={`chip-btn${view === 'season' ? ' is-active' : ''}`} onClick={() => setView('season')}>
            Season changes
          </button>
        </div>
      </section>

      <div className="diag-split">
        <section className="panel diag-col">
          <div className="hud-label diag-col-head">Best legal team against each round&rsquo;s mix</div>
          <ConvergenceChart selected={round?.round} onPick={(r) => setView(`r${r}`)} />
        </section>
        <section className="panel diag-col">
          <div className="hud-label diag-col-head">Legal teams still above the stop line</div>
          <AboveChart selected={round?.round} onPick={(r) => setView(`r${r}`)} />
        </section>
      </div>

      {round ? <RoundView r={round} /> : <SeasonView />}
    </>
  );
}

const W = 520, H = 200, L = 44, R = 16, T = 14, B = 30;

function ConvergenceChart({ selected, onPick }: { selected?: number; onPick: (r: number) => void }) {
  const n = D.rounds.length, band = (W - L - R) / n, xAt = (i: number) => L + (i + 0.5) * band;
  const lo = 0.5, hi = Math.max(STOP + 0.01, Math.ceil(Math.max(...D.rounds.map((r) => r.bestValue)) * 100) / 100);
  const yAt = (v: number) => T + ((hi - v) * (H - T - B)) / (hi - lo);
  const ticks = Array.from({ length: Math.round((hi - lo) * 100) + 1 }, (_, i) => lo + i / 100);
  return (
    <svg className="ts-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Best team's average value against the mix, by round">
      {ticks.map((t) => (
        <g key={t}>
          <line className="ts-grid" x1={L} x2={W - R} y1={yAt(t)} y2={yAt(t)} />
          <text className="ts-axis" x={L - 6} y={yAt(t) + 3} textAnchor="end">{pct(t)}</text>
        </g>
      ))}
      <line className="ts-rule is-stop" x1={L} x2={W - R} y1={yAt(STOP)} y2={yAt(STOP)} />
      <text className="ts-axis" x={L + 6} y={yAt(STOP) + 11}>stop at {pct(STOP, 1)}</text>
      {D.rounds.map((r, i) => (
        <g key={r.round}>
          <rect className={`ts-band${selected === r.round ? ' is-active' : ''}`} x={L + i * band} y={T} width={band} height={H - T - B} onClick={() => onPick(r.round)}>
            <title>{`Round ${r.round}: best team ${pct(r.bestValue, 1)}; ${r.above515.toLocaleString()} teams above ${pct(STOP, 1)}`}</title>
          </rect>
          <text className="ts-axis" x={xAt(i)} y={H - 10} textAnchor="middle">R{r.round}</text>
        </g>
      ))}
      <g className="is-w2" pointerEvents="none">
        <path className="ts-line" d={D.rounds.map((r, i) => `${i ? 'L' : 'M'}${xAt(i)},${yAt(r.bestValue)}`).join('')} />
        {D.rounds.map((r, i) => <circle key={r.round} className="ts-dot" cx={xAt(i)} cy={yAt(r.bestValue)} r={4} />)}
      </g>
    </svg>
  );
}

/** Teams over the stop line per round, on a log scale: the count the search drives to zero. */
function AboveChart({ selected, onPick }: { selected?: number; onPick: (r: number) => void }) {
  const n = D.rounds.length, band = (W - L - R) / n, bw = Math.min(28, band / 2), xAt = (i: number) => L + (i + 0.5) * band;
  const top = Math.max(1, Math.ceil(Math.log10(Math.max(10, ...D.rounds.map((r) => r.above515 + 1)))));
  const yAt = (c: number) => T + (1 - Math.log10(c + 1) / top) * (H - T - B);
  return (
    <svg className="ts-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Teams above the stop line, by round">
      {Array.from({ length: top + 1 }, (_, e) => (
        <g key={e}>
          <line className="ts-grid" x1={L} x2={W - R} y1={yAt(10 ** e - 1)} y2={yAt(10 ** e - 1)} />
          <text className="ts-axis" x={L - 6} y={yAt(10 ** e - 1) + 3} textAnchor="end">{e ? (10 ** e).toLocaleString() : '0'}</text>
        </g>
      ))}
      {D.rounds.map((r, i) => (
        <g key={r.round}>
          <rect className={`ts-band${selected === r.round ? ' is-active' : ''}`} x={L + i * band} y={T} width={band} height={H - T - B} onClick={() => onPick(r.round)}>
            <title>{`Round ${r.round}: ${r.above515.toLocaleString()} teams above ${pct(STOP, 1)}, ${r.above52.toLocaleString()} above 52%`}</title>
          </rect>
          <rect className="ts-bar is-w2" x={xAt(i) - bw / 2} y={yAt(r.above515)} width={bw} height={Math.max(1, yAt(0) - yAt(r.above515))} pointerEvents="none" />
          <text className="ts-label" x={xAt(i)} y={yAt(r.above515) - 4} textAnchor="middle">{r.above515.toLocaleString()}</text>
          <text className="ts-axis" x={xAt(i)} y={H - 10} textAnchor="middle">R{r.round}</text>
        </g>
      ))}
    </svg>
  );
}

/** Each Pokémon's presence in a round's mix (the summed share of the mix teams that bring it), with the change from
 *  the previous round: which pieces the equilibrium leans on, and which the search moved toward or away from. */
function presence(r: Round) {
  const m = new Map<string, number>();
  for (const f of r.field) for (const p of f.team) m.set(p, (m.get(p) ?? 0) + f.share);
  const total = r.field.reduce((a, f) => a + f.share, 0) || 1;
  for (const [k, v] of m) m.set(k, v / total);
  return m;
}
function PieceChart({ r }: { r: Round }) {
  const now = presence(r), prevRound = D.rounds.find((x) => x.round === r.round - 1);
  const prev = prevRound ? presence(prevRound) : null;
  const rows = [...now].sort((a, b) => b[1] - a[1]).slice(0, 16);
  const RH = 22, LW = 190, VW = 110, CW = W - LW - VW, H2 = rows.length * RH + 8, max = rows[0]?.[1] ?? 1;
  return (
    <svg className="ts-chart" style={{ maxWidth: 640 }} viewBox={`0 0 ${W} ${H2}`} role="img" aria-label={`Pokémon presence in the round ${r.round} mix`}>
      {rows.map(([p, v], i) => {
        const y = 4 + i * RH, d = prev ? v - (prev.get(p) ?? 0) : null;
        return (
          <g key={p}>
            <title>{`${movesOf(p)}: in ${pct(v, 1)} of the mix${d != null ? ` (${d >= 0 ? '+' : ''}${(d * 100).toFixed(1)} points from round ${r.round - 1})` : ''}`}</title>
            <text className="ts-axis" x={LW - 8} y={y + RH / 2 + 4} textAnchor="end">{ddPieceName(p)}</text>
            <rect className="ts-bar is-w2" x={LW} y={y + 3} width={Math.max(2, (v / max) * CW)} height={RH - 7} />
            <text className="ts-label" x={LW + Math.max(2, (v / max) * CW) + 6} y={y + RH / 2 + 4}>
              {pct(v)}{d != null && Math.abs(d) >= 0.005 ? ` ${d > 0 ? '▲' : '▼'}${Math.abs(d * 100).toFixed(0)}` : ''}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function RoundView({ r }: { r: Round }) {
  const top = r.field[0]?.share ?? 1;
  return (
    <>
      <section className="panel panel-strong diag-headline">
        <Stat label={`Round ${r.round} · equilibrium`} value={`${r.field.length}`}
          note={`strategies in the mix${r.poolTeams ? `, solved over a pool of ${r.poolTeams} team + lead strategies` : ''}${r.edge != null ? `; in-pool edge ${pct(r.edge, 2)}` : ''}`} />
        <Stat label="Swept this round" value={`${r.newColumns}`}
          note={`new mix strategies, each played by all ${D.meta.teams.toLocaleString()} teams on every lead (${((r.newColumns * 3 * D.meta.teams) / 1e6).toFixed(1)}M games)`} />
        <Stat label="Teams above the stop line" value={r.above515.toLocaleString()} warn={!r.converged}
          note={`${r.above52.toLocaleString()} of them above 52%; the best averages ${pct(r.bestValue, 1)} against the mix`} />
      </section>
      <section className="panel mb-4">
        <div className="hud-label diag-col-head">Who the meta is built on: share of the round {r.round} mix each Pokémon appears in</div>
        <PieceChart r={r} />
      </section>
      <div className="diag-split">
        <section className="panel diag-col">
          <div className="hud-label diag-col-head">The mix: what the meta converges to (lead first)</div>
          <ol className="diag-list ts-list">
            {r.field.map((m) => (
              <li key={m.team.join()}>
                <TeamMons t={m.team} />
                <span className="diag-name">{teamName(m.team)}</span>
                <span className="ts-share"><span style={{ width: `${(m.share / top) * 100}%` }} /></span>
                <span className="numeric diag-score">{pct(m.share, 1)}</span>
              </li>
            ))}
          </ol>
        </section>
        <section className="panel diag-col">
          <div className="hud-label diag-col-head">Best teams of 3 against the mix (lead first)</div>
          <ol className="diag-list ts-list">
            {r.top.map((x, i) => (
              <li key={x.team.join()}>
                <span className="numeric diag-pos">{i + 1}</span>
                <TeamMons t={x.team} />
                <span className="diag-name">{teamName(x.team)}</span>
                <span className="numeric diag-score" title="Average game value against the mix">{pct(x.value, 1)}</span>
                <span className="numeric diag-score" title="Share of the mix it beats">win {pct(x.win)}</span>
                <span className="numeric diag-delta" title="Its worst matchup in the mix">min {pct(x.worst)}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>
      {r.sixes.length > 0 && (
        <section className="panel mb-4">
          <div className="hud-label diag-col-head">Show 6 building block: sixes that cover this mix{r.converged ? '' : ' (provisional)'}</div>
          <p className="text-faint diag-sub">
            You see their six, then bring three. A six is scored by its best three of 20 (on its best lead) against each strategy
            in the mix: pick-win is the share of the mix some three beats, depth counts strategies beaten by two different threes.
            {r.converged ? '' : ' While the mix is still moving, many sixes cover all of it, so read the ordering loosely.'}
          </p>
          <ol className="diag-list ts-list">
            {r.sixes.map((s, i) => (
              <li key={s.six.join()}>
                <span className="numeric diag-pos">{i + 1}</span>
                <TeamMons t={s.six} />
                <span className="diag-name" title={s.triples.map((t) => `${teamName(t.team)} (${pct(t.win)})`).join('\n')}>{teamName(s.six)}</span>
                <span className="numeric diag-score" title="Share of the mix some three of the six beats">{pct(s.pickWin)}</span>
                <span className="numeric diag-score" title="Average best-three value against the mix">{pct(s.pickValue, 1)}</span>
                <span className="numeric diag-delta" title={`Strategies beaten by two different threes, of ${r.field.length}`}>{s.depth}/{r.field.length}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </>
  );
}

function SeasonView() {
  return (
    <div className="diag-split">
      <section className="panel diag-col">
        <div className="hud-label diag-col-head">Move changes ({D.moveChanges.length})</div>
        <ol className="diag-list ts-list">
          {D.moveChanges.map((m) => (
            <li key={m.move}>
              <span className="diag-name">{m.move}{m.fast ? ' (fast)' : ''}</span>
              <span className="numeric diag-score">{m.changes.join(' · ')}</span>
            </li>
          ))}
        </ol>
        <div className="hud-label diag-col-head ts-watch-head">Biggest risers in PvPoke&rsquo;s preview ranking</div>
        <ol className="diag-list ts-list">
          {D.movers.map((m) => (
            <li key={m.species}>
              <Mon refId={m.species} />
              <span className="diag-name">{ddPieceName(m.species)}</span>
              <span className="numeric diag-score">#{m.from > 1000 ? '—' : m.from} → #{m.to}</span>
            </li>
          ))}
        </ol>
      </section>
      <section className="panel diag-col">
        <div className="hud-label diag-col-head">New moves learned ({D.learnsets.length} forms)</div>
        <ol className="diag-list ts-list">
          {D.learnsets.map((l) => (
            <li key={l.species}>
              <Mon refId={l.species} />
              <span className="diag-name">{ddPieceName(l.species)}{l.inPool ? '' : ' · outside the pool'}</span>
              <span className="numeric diag-score">+ {l.moves.join(', ')}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
