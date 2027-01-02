import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { leaguePatch, useAppState, type Screen } from '../state/AppState';
import { SECTIONS, SCREEN_DEFS, railIdOf, sectionOf, type ScreenDef } from '../lib/screens';
import type { Badges } from '../lib/badges';
import { LeagueTabs } from './LeagueTabs';
import { SpeciesSearch } from './SpeciesSearch';
import { NotificationBell } from './NotificationBell';
import { ThemeMenu } from './ThemeMenu';
import { ShinyStar } from './ShinyStar';
import { Brand } from './Brand';
import { ScreenIcon } from './ScreenIcon';
import { preloadScreen } from '../screens/chunks';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

function ScreenTile({ d, lit, badge, onGo }: { d: ScreenDef; lit: boolean; badge?: number; onGo: () => void }) {
  return (
    <button
      type="button"
      className={`nav-tile${lit ? ' is-active' : ''}`}
      data-screen={d.id}
      style={{ ['--tab-hue' as string]: d.hue }}
      aria-current={lit ? 'page' : undefined}
      onPointerEnter={() => preloadScreen(d.id)}
      onFocus={() => preloadScreen(d.id)}
      onClick={onGo}
      title={d.blurb}
    >
      <span className="nav-tile-glyph"><ScreenIcon id={d.id} size={22} /></span>
      <span className="nav-tile-text">
        <span className="nav-tile-kicker">{d.kicker}</span>
        <span className="nav-tile-label">{d.label}</span>
        <span className="nav-tile-blurb">{d.blurb}</span>
      </span>
      {badge ? <span className="nav-badge" aria-label={`${badge} waiting`}>{badge}</span> : null}
    </button>
  );
}

/** Screens a launcher can go to: everything chosen rather than opened from a row. */
const LAUNCHABLE = SCREEN_DEFS.filter((d) => d.id !== 'match' && d.id !== 'player');

/**
 * A command palette over the whole app: type to filter, arrows to move, Enter to go.
 *
 * Opened from the bar's launcher or with Ctrl/⌘ K from anywhere.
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
          <span className="launcher-glyph"><ScreenIcon id="search" size={22} /></span>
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
 * The top bar: tools, not destinations.
 *
 * Every screen is in `SideNav` (or `TabBar` on a phone); this holds what acts
 * on the page you are on — search, league, account, alerts and theme — and the
 * launcher for anyone who would rather type. Its underline takes the hue of the
 * section you are in.
 */
export function CommandNav({ badges, onGo }: {
  /** From the shell, which already holds the one live subscription they need. */
  badges: Badges;
  onGo: (s: Screen) => void;
}) {
  const { state, patch } = useAppState();
  const [launch, setLaunch] = useState(false);
  const go = (s: Screen) => { setLaunch(false); onGo(s); };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setLaunch((v) => !v); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      <div
        className={`nav cmd-nav ${state.screen === 'landing' ? ' has-search' : ''}`}
        style={{ ['--section-hue' as string]: sectionOf(state.screen)?.hue ?? 'var(--color-accent)' }}
      >
        <Brand />
        <ShinyStar />
        <button
          type="button"
          className="cmd-launch"
          onClick={() => setLaunch(true)}
          title="Every screen, searchable"
          aria-label="Go to any screen"
        >
          <span className="cmd-launch-glyph"><ScreenIcon id="search" size={16} /></span>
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
          <LeagueTabs value={state.league} onChange={(id) => patch(leaguePatch(id, null))} />
          <button
            className={`nav-account${state.screen === 'account' ? ' is-active' : ''}`}
            aria-current={state.screen === 'account' ? 'page' : undefined}
            onClick={() => go('account')}
            title="Sign in, and choose the name Paragon knows you by"
            aria-label="Account"
          >
            <ScreenIcon id="account" size={18} /><span className="nav-account-label">Account</span>
          </button>
          <NotificationBell />
          <ThemeMenu />
        </div>
        <span className="cmd-rail" aria-hidden="true" />
      </div>
      {launch && <Launcher screen={state.screen} badges={badges} onGo={go} onClose={() => setLaunch(false)} />}
    </>
  );
}
