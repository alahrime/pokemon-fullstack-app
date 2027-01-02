import { useEffect, useRef, useState } from 'react';
import type { Screen } from '../state/AppState';
import { SCREEN_DEFS, SECTIONS, TAB_SCREENS, railIdOf, railScreens, type ScreenDef } from '../lib/screens';
import type { Badges } from '../lib/badges';
import { preloadScreen } from '../screens/chunks';
import { ScreenIcon } from './ScreenIcon';
import { ShinyStar } from './ShinyStar';

const ACCOUNT = SCREEN_DEFS.find((d) => d.id === 'account')!;
const TABS = TAB_SCREENS.map((id) => SCREEN_DEFS.find((d) => d.id === id)!);
const GROUPS: { id: string; label: string; list: ScreenDef[] }[] = [
  ...SECTIONS.map((s) => ({ id: s.id, label: s.label, list: railScreens(s) })),
  { id: 'you', label: 'You', list: [ACCOUNT] },
];

/**
 * The phone's navigation: four screens under the thumb, and Menu for all of them.
 *
 * The sheet opens above the bar rather than over it, so Menu stays where it was
 * and closes what it opened.
 */
export function TabBar({ screen, badges, onGo }: { screen: Screen; badges: Badges; onGo: (s: Screen) => void }) {
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const lit = railIdOf(screen);
  const onBar = TAB_SCREENS.includes(lit);
  const waiting = Object.entries(badges).reduce((n, [id, c]) => n + (TAB_SCREENS.includes(id as Screen) ? 0 : c ?? 0), 0);

  useEffect(() => {
    if (!open) return;
    (sheet.current?.querySelector<HTMLElement>('[aria-current="page"]') ?? sheet.current?.querySelector('button'))?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      menu.current?.focus({ preventScroll: true });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const go = (s: Screen) => { setOpen(false); onGo(s); };

  return (
    <nav className="tabbar" aria-label="Quick screens">
      {open && (
        <>
          <div className="sheet-scrim" onClick={() => setOpen(false)} />
          <div className="menu-sheet" id="menu-sheet" ref={sheet} role="region" aria-label="All screens">
            {GROUPS.map((g) => (
              <div key={g.id} className="menu-group" role="group" aria-labelledby={`menu-${g.id}`}>
                <div id={`menu-${g.id}`} className="side-nav-title">{g.label}</div>
                <div className="menu-grid">
                  {g.list.map((d) => {
                    const n = badges[d.id];
                    return (
                      <button
                        key={d.id}
                        type="button"
                        className={`menu-tile${lit === d.id ? ' is-active' : ''}`}
                        data-screen={d.id}
                        style={{ ['--tab-hue' as string]: d.hue }}
                        aria-current={lit === d.id ? 'page' : undefined}
                        onClick={() => go(d.id)}
                      >
                        <ScreenIcon id={d.id} size={22} />
                        <span>{d.label}</span>
                        {n ? <span className="nav-badge" aria-label={`${n} waiting`}>{n}</span> : null}
                      </button>
                    );
                  })}
                  {g.id === 'you' && <div className="menu-shiny"><ShinyStar /><span aria-hidden="true">Shiny sprites</span></div>}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      <div className="tabbar-row">
        {TABS.map((d) => (
          <button
            key={d.id}
            type="button"
            className={`tabbar-item${!open && lit === d.id ? ' is-active' : ''}`}
            data-screen={d.id}
            style={{ ['--tab-hue' as string]: d.hue }}
            aria-current={lit === d.id ? 'page' : undefined}
            onPointerEnter={() => preloadScreen(d.id)}
            onClick={() => go(d.id)}
          >
            <ScreenIcon id={d.id} size={22} />
            <span>{d.label}</span>
          </button>
        ))}
        <button
          ref={menu}
          type="button"
          className={`tabbar-item is-menu${open || (!onBar && screen !== 'landing') ? ' is-active' : ''}`}
          aria-expanded={open}
          aria-controls="menu-sheet"
          aria-label={waiting ? `Menu, ${waiting} waiting` : 'Menu'}
          onClick={() => setOpen((v) => !v)}
        >
          <ScreenIcon id={open ? 'close' : 'menu'} size={22} />
          <span>Menu</span>
          {waiting ? <span className="nav-badge" aria-hidden="true">{waiting}</span> : null}
        </button>
      </div>
    </nav>
  );
}
