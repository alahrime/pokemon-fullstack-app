import { useEffect, useRef } from 'react';
import type { Screen } from '../state/AppState';
import { SECTIONS, railIdOf, railScreens } from '../lib/screens';
import type { Badges } from '../lib/badges';
import { preloadScreen } from '../screens/chunks';
import { Brand } from './Brand';
import { ScreenIcon } from './ScreenIcon';

/**
 * Every screen, grouped by section, down the left of every page.
 *
 * It replaced two menus: sections across the top, and a rail of only the
 * current section's screens beside the page, which hid most of the app at any
 * moment. Narrower windows fold it to icons over small labels (nav.css), and a
 * phone gets `TabBar` instead.
 */
export function SideNav({ screen, badges, onGo }: { screen: Screen; badges: Badges; onGo: (s: Screen) => void }) {
  const lit = railIdOf(screen);
  const box = useRef<HTMLElement>(null);

  // A short window scrolls the list. Bring the current screen into it without moving the page.
  useEffect(() => {
    const el = box.current;
    const tab = el?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!el || !tab) return;
    const a = el.getBoundingClientRect();
    const b = tab.getBoundingClientRect();
    if (b.top < a.top) el.scrollTop -= a.top - b.top;
    else if (b.bottom > a.bottom) el.scrollTop += b.bottom - a.bottom;
  }, [lit]);

  return (
    <nav className="side-nav" aria-label="Screens" ref={box}>
      <Brand className="side-nav-brand" />
      {SECTIONS.map((s) => (
        <div key={s.id} className="side-nav-group" role="group" aria-labelledby={`side-${s.id}`}>
          <div id={`side-${s.id}`} className="side-nav-title">{s.label}</div>
          {railScreens(s).map((d) => {
            const n = badges[d.id];
            return (
              <button
                key={d.id}
                type="button"
                className={`nav-tab${lit === d.id ? ' is-active' : ''}`}
                data-screen={d.id}
                style={{ ['--tab-hue' as string]: d.hue }}
                aria-current={lit === d.id ? 'page' : undefined}
                onPointerEnter={() => preloadScreen(d.id)}
                onFocus={() => preloadScreen(d.id)}
                onClick={() => onGo(d.id)}
                title={d.blurb}
              >
                <ScreenIcon id={d.id} />
                <span className="nav-tab-label">{d.label}</span>
                {n ? <span className="nav-badge" aria-label={`${n} waiting`}>{n}</span> : null}
              </button>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
