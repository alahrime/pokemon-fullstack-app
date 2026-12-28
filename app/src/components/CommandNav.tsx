import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { leaguePatch, useAppState, type Screen } from '../state/AppState';
import { SECTIONS, SCREEN_DEFS, railIdOf, railScreens, sectionOf, type ScreenDef, type SectionDef } from '../lib/screens';
import type { Badges } from '../lib/badges';
import { LeagueTabs } from './LeagueTabs';
import { SpeciesSearch } from './SpeciesSearch';
import { NotificationBell } from './NotificationBell';
import { ThemeMenu } from './ThemeMenu';
import { ShinyStar } from './ShinyStar';
import { preloadScreen } from '../screens/chunks';

/** Hover intent: long enough that sweeping the pointer across the bar does not flash the panel. */
const OPEN_MS = 90;
const CLOSE_MS = 180;

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

function ScreenTile({ d, lit, badge, onGo, compact = false }: { d: ScreenDef; lit: boolean; badge?: number; onGo: () => void; compact?: boolean }) {
  return (
    <button
      type="button"
      className={`nav-tile${lit ? ' is-active' : ''}${compact ? ' is-compact' : ''}`}
      data-screen={d.id}
      style={{ ['--tab-hue' as string]: d.hue }}
      aria-current={lit ? 'page' : undefined}
      onPointerEnter={() => preloadScreen(d.id)}
      onFocus={() => preloadScreen(d.id)}
      onClick={onGo}
      title={d.blurb}
    >
      <span className="nav-tile-glyph" aria-hidden="true">{d.glyph}</span>
      <span className="nav-tile-text">
        <span className="nav-tile-kicker">{d.kicker}</span>
        <span className="nav-tile-label">{d.label}</span>
        {!compact && <span className="nav-tile-blurb">{d.blurb}</span>}
      </span>
      {badge ? <span className="nav-badge" aria-label={`${badge} waiting`}>{badge}</span> : null}
    </button>
  );
}

/**
 * Every section at once, opened from any section trigger.
 *
 * The old bar showed three words and hid the sixteen screens behind them until
 * one was clicked — so reaching Moves from Chat took two page loads. Here,
 * pointing at any section opens the whole map, with the one pointed at lit, and
 * every screen is one click from wherever you are.
 */
function MegaPanel({ hot, screen, badges, onGo, onEnter, onLeave }: {
  hot: SectionDef['id'];
  screen: Screen;
  badges: Badges;
  onGo: (s: Screen) => void;
  onEnter: () => void;
  onLeave: () => void;
}) {
  const lit = railIdOf(screen);
  return (
    <div className="nav-mega" role="region" aria-label="All screens" onPointerEnter={onEnter} onPointerLeave={onLeave}>
      <div className="nav-mega-inner">
        {SECTIONS.map((s) => (
          <div key={s.id} className={`nav-mega-col${hot === s.id ? ' is-hot' : ''}`} style={{ ['--tab-hue' as string]: s.hue }}>
            <div className="nav-mega-head">
              <span className="nav-mega-glyph" aria-hidden="true">{s.glyph}</span>
              <span className="nav-mega-title">{s.label}</span>
              <span className="nav-mega-blurb">{s.blurb}</span>
            </div>
            <div className="nav-mega-tiles">
              {railScreens(s).map((d) => (
                <ScreenTile key={d.id} d={d} lit={lit === d.id} badge={badges[d.id]} onGo={() => onGo(d.id)} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Screens a launcher can go to: everything chosen rather than opened from a row. */
const LAUNCHABLE = SCREEN_DEFS.filter((d) => d.id !== 'match' && d.id !== 'player');

/**
 * A command palette over the whole app: type to filter, arrows to move, Enter to go.
 *
 * Opened from the bar's launcher or with Ctrl/⌘ K from anywhere. It is the
 * phone's way to every screen too, where there is no hover to open the panel.
 */
function Launcher({ screen, badges, onGo, onClose }: { screen: Screen; badges: Badges; onGo: (s: Screen) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const hits = useMemo(() => {
    const n = q.trim().toLowerCase();
    if (!n) return LAUNCHABLE;
    return LAUNCHABLE.filter((d) => `${d.label} ${d.kicker} ${d.blurb} ${sectionOf(d.id)?.label ?? ''}`.toLowerCase().includes(n));
  }, [q]);
  const sel = Math.min(at, Math.max(0, hits.length - 1));

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    input.current?.focus({ preventScroll: true });
    return () => { if (opener?.isConnected) opener.focus({ preventScroll: true }); };
  }, []);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); setAt((sel + 1) % Math.max(1, hits.length)); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); setAt((sel - 1 + hits.length) % Math.max(1, hits.length)); }
    else if (e.key === 'Enter' && hits[sel]) { e.preventDefault(); onGo(hits[sel].id); }
  };

  const lit = railIdOf(screen);
  const groups: { label: string; hue: string; list: ScreenDef[] }[] = [
    ...SECTIONS.map((s) => ({ label: s.label, hue: s.hue, list: hits.filter((d) => sectionOf(d.id)?.id === s.id) })),
    { label: 'You', hue: 'var(--type-normal)', list: hits.filter((d) => !sectionOf(d.id)) },
  ].filter((g) => g.list.length);

  // Portalled: the bar's backdrop-filter makes it the containing block of any fixed descendant.
  return createPortal(
    <div className="modal-scrim launcher-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="launcher" role="dialog" aria-modal="true" aria-label="Go to a screen" onKeyDown={onKey}>
        <div className="launcher-field">
          <span className="launcher-glyph" aria-hidden="true">⌕</span>
          <input
            ref={input}
            className="launcher-input"
            value={q}
            onChange={(e) => { setQ(e.target.value); setAt(0); }}
            placeholder="Go to… rankings, teams, chat, tracker"
            aria-label="Filter screens"
            role="combobox"
            aria-expanded="true"
            aria-controls="launcher-list"
            aria-activedescendant={hits[sel] ? `launch-${hits[sel].id}` : undefined}
          />
          <kbd className="launcher-kbd">esc</kbd>
        </div>
        <div className="launcher-body" id="launcher-list" role="listbox">
          {groups.map((g) => (
            <div key={g.label} className="launcher-group" style={{ ['--tab-hue' as string]: g.hue }}>
              <div className="hud-label launcher-group-label">{g.label}</div>
              <div className="launcher-grid">
                {g.list.map((d) => (
                  <div key={d.id} id={`launch-${d.id}`} role="option" aria-selected={hits[sel]?.id === d.id} className={hits[sel]?.id === d.id ? 'is-sel' : ''}>
                    <ScreenTile d={d} lit={lit === d.id} badge={badges[d.id]} onGo={() => onGo(d.id)} />
                  </div>
                ))}
              </div>
            </div>
          ))}
          {!hits.length && <p className="text-faint launcher-empty">No screen matches “{q}”.</p>}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * The top bar: a glass command strip.
 *
 * Brand, the three sections (click goes to the section's first screen; point
 * at or focus any of them and the whole map opens beneath), a launcher with a
 * keyboard shortcut, and the league, account, alerts and theme on the right.
 * The underline rail takes the hue of the section you are in, so where you are
 * reads from the corner of the eye.
 */
/** `badges` comes from the shell, which already holds the one live subscription they need. */
export function CommandNav({ badges }: { badges: Badges }) {
  const { state, patch } = useAppState();
  const current = sectionOf(state.screen);
  const [hot, setHot] = useState<SectionDef['id'] | null>(null);
  const [launch, setLaunch] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bar = useRef<HTMLDivElement>(null);

  const clear = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
  const openSoon = (id: SectionDef['id']) => { clear(); timer.current = setTimeout(() => setHot(id), hot ? 0 : OPEN_MS); };
  const closeSoon = () => { clear(); timer.current = setTimeout(() => setHot(null), CLOSE_MS); };
  useEffect(() => clear, []);

  const go = useCallback((s: Screen) => {
    clear();
    setHot(null);
    setLaunch(false);
    patch({ screen: s, activeTournamentId: null });
  }, [patch]);

  // Ctrl/⌘ K from anywhere; Escape folds the panel.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setHot(null); setLaunch((v) => !v); }
      else if (e.key === 'Escape') setHot(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Focus leaving the bar and its panel closes the panel.
  const onBlur = (e: React.FocusEvent) => {
    if (!bar.current?.contains(e.relatedTarget as Node | null)) setHot(null);
  };

  const leagues = <LeagueTabs value={state.league} onChange={(id) => patch(leaguePatch(id, null))} />;
  return (
    <>
      <div className="nav-slim">{leagues}</div>
      <div
        ref={bar}
        className={`nav cmd-nav flex-wrap ${hot ? 'is-open' : ''}${state.screen === 'landing' ? ' has-search' : ''}`}
        style={{ ['--section-hue' as string]: current?.hue ?? 'var(--color-accent)' }}
        onBlur={onBlur}
      >
        <button className="nav-brand" onClick={() => patch({ screen: 'landing', deckQuery: '' })} title="Live rankings — the start">
          <span className="nav-brand-mark" aria-hidden="true" />
          PARAGON<span className="text-(--color-accent)">/</span>IV
        </button>
        <ShinyStar />
        <nav className="cmd-sections" aria-label="Sections" onPointerLeave={closeSoon}>
          {SECTIONS.map((s) => {
            const active = current?.id === s.id;
            return (
              <button
                key={s.id}
                className={`nav-section${active ? ' is-active' : ''}${hot === s.id ? ' is-hot' : ''}`}
                data-section={s.id}
                style={{ ['--tab-hue' as string]: s.hue }}
                aria-current={active ? 'page' : undefined}
                aria-expanded={hot !== null}
                aria-haspopup="true"
                onPointerEnter={(e) => { if (e.pointerType === 'mouse') openSoon(s.id); }}
                onFocus={() => setHot((h) => (h ? s.id : h))}
                onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setHot(s.id); } }}
                onClick={() => go(s.screens[0])}
                title={s.blurb}
              >
                <span className="nav-tab-glyph" aria-hidden="true">{s.glyph}</span>
                <span className="nav-tab-label">{s.label}</span>
                <span className="nav-section-caret" aria-hidden="true">▾</span>
              </button>
            );
          })}
        </nav>
        <button
          type="button"
          className="cmd-launch"
          onClick={() => { setHot(null); setLaunch(true); }}
          title="Every screen, searchable"
          aria-label="Go to any screen"
        >
          <span className="cmd-launch-glyph" aria-hidden="true">⌘</span>
          <span className="cmd-launch-label">Jump to…</span>
          <kbd className="cmd-launch-kbd">{isMac ? '⌘' : 'Ctrl'} K</kbd>
        </button>
        {/* Home only: the screens that read a species carry their own picker. */}
        {state.screen === 'landing' && (
          <SpeciesSearch
            id="nav-species"
            className="nav-search"
            value={state.species}
            onChange={(id) => patch({ species: id, moveIdx: 0, chargeIds: [], screen: 'report' })}
            placeholder="Search any Pokémon…"
            includeShowcase
            startEmpty
          />
        )}
        <div className="nav-right">
          {leagues}
          <button
            className={`nav-account${state.screen === 'account' ? ' is-active' : ''}`}
            aria-current={state.screen === 'account' ? 'page' : undefined}
            onClick={() => go('account')}
            title="Sign in, and choose the name Paragon knows you by"
            aria-label="Account"
          >
            <span aria-hidden="true">◉</span><span className="nav-account-label"> Account</span>
          </button>
          <NotificationBell />
          <ThemeMenu />
        </div>
        <span className="cmd-rail" aria-hidden="true" />
        {hot && (
          <MegaPanel hot={hot} screen={state.screen} badges={badges} onGo={go} onEnter={clear} onLeave={closeSoon} />
        )}
      </div>
      {launch && <Launcher screen={state.screen} badges={badges} onGo={go} onClose={() => setLaunch(false)} />}
    </>
  );
}
