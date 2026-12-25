import { Suspense } from 'react';
import { leaguePatch, useAppState } from '../state/AppState';
import { SpeciesSearch } from '../components/SpeciesSearch';
import { Sprite } from '../components/Sprite';
import { LeagueEmblem } from '../components/LeagueEmblem';
import { LoadingPanel } from '../components/Hud';
import { LEAGUES, ROSTER, parseRef, speciesOf } from '../lib/data';
import { summaryFor } from '../lib/summary';
import { lazyChunk } from '../lib/lazyChunk';
import type { LeagueId } from '../lib/types';

/**
 * The way in: the live meta, not a splash.
 *
 * Someone arriving wants to know what is strong right now, in the league they
 * play. So the first screen is that — the three leagues as panels, each with its
 * current top three standing in it, and beneath them the chosen league's
 * ranking dealt out as cards, with the matchups between them simulated live.
 * Search stays one glance away in the hero for anyone who already has a
 * Pokémon in mind; every other screen is in the nav's launcher.
 *
 * The hero renders from summary.json alone (a few hundred bytes); the board is
 * its own chunk because it reads rankings.json, which must stay out of the
 * entry chunk.
 */
const MetaBoard = lazyChunk(() => import('./MetaBoard'));

const CAPS: Record<LeagueId, string> = { great: '1,500 CP', ultra: '2,500 CP', master: 'No cap' };
const SHORT: Record<LeagueId, string> = { great: 'Great League', ultra: 'Ultra League', master: 'Master League' };

function LeaguePanel({ id, active, onPick }: { id: LeagueId; active: boolean; onPick: () => void }) {
  const top = summaryFor(id).featured.slice(0, 3);
  return (
    <button
      type="button"
      className={`lg-panel${active ? ' is-active' : ''}`}
      data-league={id}
      aria-pressed={active}
      onClick={onPick}
      style={{
        ['--lg' as string]: `var(--lg-${id})`,
        ['--lg-deep' as string]: `var(--lg-${id}-deep)`,
        ['--lg-accent' as string]: `var(--lg-${id}-accent)`,
      }}
    >
      <span className="lg-panel-head">
        <LeagueEmblem league={id} size={40} />
        <span className="lg-panel-text">
          <span className="lg-panel-name">{SHORT[id]}</span>
          <span className="numeric lg-panel-cap">{CAPS[id]}</span>
        </span>
      </span>
      <span className="lg-panel-top" aria-label={`Top three: ${top.map((r) => speciesOf(r)?.name).join(', ')}`}>
        {top.map((ref, i) => {
          const sp = speciesOf(ref);
          if (!sp) return null;
          return (
            <span key={ref} className={`lg-panel-mon is-p${i + 1}`} style={{ ['--t1' as string]: `var(--type-${sp.types[0]})` }}>
              <Sprite sprite={sp.sprite} dex={sp.dex} size={i === 0 ? 84 : 64} shadow={parseRef(ref).shadow} />
              <span className="numeric lg-panel-pos">{i + 1}</span>
            </span>
          );
        })}
      </span>
    </button>
  );
}

export function LandingScreen() {
  const { state, patch } = useAppState();
  const summary = summaryFor(state.league);

  return (
    <div className="landing">
      <section className="landing-hero">
        <div className="landing-hero-clip" aria-hidden="true">
          <div className="landing-hero-glow" />
        </div>
        <div className="landing-hero-inner">
          <div className="landing-hero-copy">
            <p className="hud-label landing-kicker">
              <span className="landing-live-dot" aria-hidden="true" /> Live meta · Pokémon GO PvP · engine rev {summary.engineRev}
            </p>
            <h1 className="landing-title">
              What wins in{' '}
              <span className="landing-title-accent">{SHORT[state.league]}</span>
              <span className="landing-title-tail">right now.</span>
            </h1>
            <p className="landing-sub text-muted">
              Every league-legal form, ranked by PvPoke's method on {ROSTER.length.toLocaleString()} simulated builds —
              and the head of the meta fought against itself, so you see who it beats, who beats it, and why.
            </p>
          </div>
          <div className="landing-search">
            <span className="hud-label">Have one in mind?</span>
            <SpeciesSearch
              id="landing-species"
              includeShowcase
              value={state.species}
              onChange={(id) => patch({ species: id, moveIdx: 0, chargeIds: [], screen: 'report' })}
              placeholder="Search any Pokémon…"
              className="landing-search-input relative"
              startEmpty
            />
          </div>
        </div>

        <div className="lg-panels" role="group" aria-label="League">
          {LEAGUES.map((l) => (
            <LeaguePanel key={l.id} id={l.id} active={state.league === l.id} onPick={() => patch(leaguePatch(l.id, null))} />
          ))}
        </div>
      </section>

      <div className="landing-board-wrap">
        <Suspense fallback={<LoadingPanel label="Loading the live rankings" className="lazy-fallback" />}>
          <MetaBoard />
        </Suspense>
      </div>
    </div>
  );
}
