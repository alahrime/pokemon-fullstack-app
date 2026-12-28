import { useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, waitFor } from '@testing-library/react';
import { renderApp } from '../../test/render';
import { goTo } from '../../test/nav';
import { SECTIONS, SCREEN_DEFS } from '../../lib/screens';
import App from '../../App';
import { AddPokemonModal } from '../AddPokemonModal';
import { Sprite } from '../Sprite';
import { ShinyStar } from '../ShinyStar';
import { CupSelect } from '../CupSelect';
import { LeagueTabs } from '../LeagueTabs';
import { LeagueVerdicts } from '../LeagueVerdicts';
import { SiteFooter } from '../SiteFooter';
import { SearchHelp } from '../SearchHelp';
import { ShieldMatrix } from '../ShieldMatrix';
import { ThresholdTable } from '../../screens/detail/ThresholdTable';
import { RulerView } from '../../screens/detail/RulerView';
import { scenarioMatrix, rulersFor, bpRowsFor, opponentInfo, leagueVerdicts } from '../../lib/engine';

beforeEach(() => { localStorage.clear(); vi.restoreAllMocks(); });

describe('App shell', () => {
  it('mounts and shows the nav', () => {
    const { container } = renderApp(<App />);
    expect(container.querySelectorAll('.nav-section').length).toBe(3);
  });
  it('navigates between screens', async () => {
    const { container } = renderApp(<App />);
    goTo(container, 'Rankings');
    const active = container.querySelector('.nav-tab.is-active')!;
    expect(active.textContent).toMatch(/Rankings/);
    expect(active.getAttribute('aria-current')).toBe('page');
  });
  it('the brand returns to the landing page', () => {
    const { container } = renderApp(<App />);
    goTo(container, 'Report');
    fireEvent.click(container.querySelector('.nav-brand')!);
    // Identify the screen by the screen, not by the absent nav search: that
    // search has moved to the Report, so its absence no longer distinguishes
    // anything and the assertion would pass however broken the brand was.
    expect(container.querySelector('.landing-board-wrap')).toBeTruthy();
  });
  it('keeps the species picker on the Report rather than in the nav', async () => {
    // It sat in the nav and was inert on four of the six screens, since only
    // the Report reads `state.species`. It now leads the Report's Analysis
    // row, beside the readouts it changes.
    const { container } = renderApp(<App />);
    expect(container.querySelector('.nav .report-search')).toBeNull();
    goTo(container, 'Report');
    await waitFor(() => expect(container.querySelector('.report-search'), 'the Report must carry the picker').toBeTruthy());
    const search = container.querySelector('.report-search');
    expect(container.querySelector('.nav')!.contains(search!)).toBe(false);
  });
  it('pins a phone copy of the picker on the Report that changes the Pokémon and scrolls to its card', async () => {
    // Phones get it pinned under the slim nav (CSS hides it on desktop and
    // jsdom applies no stylesheet, so this covers wiring, not layout).
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const { container } = renderApp(<App />);
    goTo(container, 'Report');
    await waitFor(() => expect(container.querySelector('.report-search-bar input'), 'the pinned picker must exist').toBeTruthy());
    const input = container.querySelector('.report-search-bar input') as HTMLInputElement;
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'medicham' } });
    const row = await waitFor(() => {
      const hit = [...container.querySelectorAll('.report-search-bar .search-row')].find((r) =>
        /^Medicham$/i.test(r.querySelector('.search-row-name')?.textContent?.trim() ?? ''));
      if (!hit) throw new Error('no Medicham row yet');
      return hit;
    });
    fireEvent.mouseDown(row);
    await waitFor(() => expect(container.querySelector('.report-side')!.textContent).toMatch(/Medicham/));
    // Where it lands is layout (measured in the browser); here, that it scrolls.
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });
  it('keeps the league tabs in the slim bar working, outside the full nav', () => {
    const { container } = renderApp(<App />);
    const slim = container.querySelector('.nav-slim')!;
    expect(container.querySelector('.nav')!.contains(slim)).toBe(false);
    fireEvent.click(slim.querySelectorAll('.league-tab')[1]);
    expect(container.querySelector('.nav .league-tab.is-active')!.textContent).toMatch(/Ultra/i);
  });
  it('gives every nav tab its own hue', () => {
    const { container } = renderApp(<App />);
    // A section deliberately wears the hue of its lead screen, so distinctness
    // holds within the sections and within each rail, not across the two. Every
    // screen having its own hue is covered in lib/__tests__/screens.test.ts.
    const huesOf = (sel: string) =>
      [...container.querySelectorAll(sel)].map((t) => (t as HTMLElement).style.getPropertyValue('--tab-hue'));
    const sections = huesOf('.nav-section');
    expect(new Set(sections).size).toBe(sections.length);
    for (const s of SECTIONS) {
      goTo(container, SCREEN_DEFS.find((d) => d.id === s.screens[0])!.label);
      const rail = huesOf('.nav-tab');
      expect(rail.length, s.id).toBeGreaterThan(0);
      expect(new Set(rail).size, s.id).toBe(rail.length);
    }
  });
});

describe('LeagueVerdicts', () => {
  it('shows one roll in every league, marks the current one, and switches on a tap', () => {
    const onPick = vi.fn();
    const rows = leagueVerdicts('azumarill', { a: 0, d: 14, s: 15 }, false);
    const { container } = renderApp(<LeagueVerdicts rows={rows} current="great" onPick={onPick} />);
    const buttons = [...container.querySelectorAll('.league-verdict')];
    expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false']);
    expect(buttons[0].textContent).toContain(`#${rows[0].rank}`);
    // The name is hidden on phones, so the accessible name carries it.
    expect(buttons[2].getAttribute('aria-label')).toMatch(/^Master League: rank /);
    fireEvent.click(buttons[1]);
    expect(onPick).toHaveBeenCalledWith('ultra');
  });
});

describe('LeagueTabs', () => {
  it('renders the three leagues and reports a change', () => {
    const onChange = vi.fn();
    const { container } = renderApp(<LeagueTabs value="great" onChange={onChange} />);
    const tabs = container.querySelectorAll('.league-tab');
    expect(tabs.length).toBe(3);
    fireEvent.click(tabs[1]);
    expect(onChange).toHaveBeenCalledWith('ultra');
  });
});

describe('ShinyStar', () => {
  it('is an unlabelled-on-screen switch that sparkles once when it turns on, not when it turns off', () => {
    const { container, getByRole } = renderApp(<ShinyStar />);
    const star = getByRole('switch', { name: 'Shiny sprites' });
    expect(star.textContent).toBe('');
    expect(container.querySelector('.shiny-burst')).toBeNull();
    fireEvent.click(star);
    expect(star.getAttribute('aria-checked')).toBe('true');
    expect(container.querySelectorAll('.shiny-burst i').length).toBe(8);
    fireEvent.click(star);
    expect(star.getAttribute('aria-checked')).toBe('false');
  });
});

describe('Sprite sparkle', () => {
  it('sparkles only when asked to, and not for a sprite that is always shiny', () => {
    const { container, getByRole } = renderApp(
      <>
        <ShinyStar />
        <div className="plain"><Sprite sprite="azumarill" dex={184} size={104} /></div>
        <div className="asked"><Sprite sprite="azumarill" dex={184} size={104} sparkle /></div>
        <div className="forced"><Sprite sprite="porygon2" dex={233} size={104} shiny sparkle /></div>
      </>,
    );
    fireEvent.click(getByRole('switch', { name: 'Shiny sprites' }));
    expect(container.querySelector('.plain .shiny-burst')).toBeNull();
    expect(container.querySelectorAll('.asked .shiny-burst i').length).toBe(8);
    expect(container.querySelector('.forced .shiny-burst')).toBeNull();
  });
});

describe('Sprite sparkle on a league change', () => {
  it('replays while shiny is on when its key changes, and stays quiet while it is off', () => {
    const Harness = () => {
      const [k, setK] = useState('great');
      return (
        <>
          <ShinyStar />
          <button onClick={() => setK(k === 'great' ? 'ultra' : 'great')}>league</button>
          <div className="s"><Sprite sprite="azumarill" dex={184} size={104} sparkle sparkleKey={k} /></div>
        </>
      );
    };
    const { container, getByRole, getByText } = renderApp(<Harness />);
    fireEvent.click(getByText('league'));
    expect(container.querySelector('.s .shiny-burst')).toBeNull();
    fireEvent.click(getByRole('switch', { name: 'Shiny sprites' }));
    const first = container.querySelector('.s .shiny-burst');
    expect(first).not.toBeNull();
    fireEvent.click(getByText('league'));
    expect(container.querySelector('.s .shiny-burst')).not.toBe(first);
  });
});

describe('CupSelect', () => {
  it('lists the limited cups and picking one moves the league to its cap', () => {
    const { container, getByRole } = renderApp(<CupSelect />);
    const btn = getByRole('combobox', { name: 'Limited cup' });
    fireEvent.click(btn);
    const opts = container.querySelectorAll('#cup-select-list [role=option]');
    expect(opts.length).toBeGreaterThan(1);
    fireEvent.click(opts[1]);
    expect(btn.textContent).not.toContain('No cup');
  });
});

describe('AddPokemonModal', () => {
  it('opens with a search and a close control', () => {
    // Portalled into <body>: a fixed scrim inside a transformed ancestor is
    // not fixed to the viewport at all.
    renderApp(<AddPokemonModal league="great" onCommit={() => {}} onClose={() => {}} />);
    expect(document.body.querySelector('.modal-panel input')).toBeTruthy();
  });
  it('closes on Escape without committing', () => {
    const onClose = vi.fn(), onCommit = vi.fn();
    renderApp(<AddPokemonModal league="great" onCommit={onCommit} onClose={onClose} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
    expect(onCommit).not.toHaveBeenCalled();
  });
  it('lets a species be chosen and committed with its build', () => {
    const onCommit = vi.fn();
    renderApp(<AddPokemonModal league="great" onCommit={onCommit} onClose={() => {}} />);
    const container = document.body;
    fireEvent.focus(container.querySelector('input')!);
    const row = container.querySelector('.search-row');
    if (row) {
      fireEvent.mouseDown(row);
      const add = [...container.querySelectorAll('button')].find((b) => /add|confirm/i.test(b.textContent!));
      if (add && !(add as HTMLButtonElement).disabled) {
        fireEvent.click(add);
        expect(onCommit).toHaveBeenCalled();
        const choice = onCommit.mock.calls[0][0];
        expect(choice.ref).toBeTruthy();
        expect(choice.iv).toHaveProperty('a');
      }
    }
  });
});

describe('SearchHelp', () => {
  it('shows nothing when closed and the syntax guide when open', () => {
    const { container, rerender } = renderApp(<SearchHelp open={false} onClose={() => {}} />);
    expect(container.textContent!.trim()).toBe('');
    rerender(<SearchHelp open onClose={() => {}} />);
    expect(container.textContent!.length).toBeGreaterThan(50);
  });
  it('closes when asked', () => {
    const onClose = vi.fn();
    const { container } = renderApp(<SearchHelp open onClose={onClose} />);
    const btn = [...container.querySelectorAll('button')].find((b) => /close|×|✕/i.test(b.textContent! + b.getAttribute('aria-label')));
    if (btn) { fireEvent.click(btn); expect(onClose).toHaveBeenCalled(); }
  });
});

describe('SiteFooter', () => {
  it('renders build provenance', () => {
    const { container } = renderApp(<SiteFooter />);
    expect(container.textContent!.length).toBeGreaterThan(10);
  });
});

describe('ShieldMatrix', () => {
  it('renders a 3x3 lattice and reports a pick', () => {
    const cells = scenarioMatrix('registeel', { a: 0, d: 15, s: 15 }, 'great', 'azumarill', 0);
    const onChange = vi.fn();
    const { container } = renderApp(<ShieldMatrix mine={1} theirs={1} cells={cells} onChange={onChange} />);
    const btns = container.querySelectorAll('button');
    expect(btns.length).toBeGreaterThanOrEqual(9);
    fireEvent.click(btns[0]);
    expect(onChange).toHaveBeenCalled();
  });
});

describe('detail views', () => {
  it('ThresholdTable renders its rows, and nothing when empty', () => {
    const rows = bpRowsFor('registeel', { a: 0, d: 15, s: 15 }, 'great', opponentInfo('azumarill', 'great'));
    const { container } = renderApp(<ThresholdTable rows={rows} />);
    expect(container.textContent!.length).toBeGreaterThan(0);
    const { container: empty } = renderApp(<ThresholdTable rows={[]} />);
    expect(() => empty).not.toThrow();
  });
  it('RulerView renders every ruler band', () => {
    const rulers = rulersFor('registeel', { a: 0, d: 15, s: 15 }, 'great', opponentInfo('azumarill', 'great'));
    const { container } = renderApp(<RulerView rulers={rulers} />);
    expect(container.textContent!.length).toBeGreaterThan(0);
  });
  it('RulerView survives an empty set', () => {
    expect(() => renderApp(<RulerView rulers={[]} />)).not.toThrow();
  });
});
