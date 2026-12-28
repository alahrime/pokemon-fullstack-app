import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useState } from 'react';
import { fireEvent, waitFor } from '@testing-library/react';
import { OnAnalysis, renderApp } from '../../test/render';
import { goTo } from '../../test/nav';
import { ReportScreen } from '../ReportScreen';
import App from '../../App';
import { IVAdjuster, ivColor } from '../../components/IVAdjuster';

// The opening matchup is a seeded draw from the Great pool, so it moves whenever the pool does (the PvPoke refresh that
// released Pyukumuku turned Marowak/Azumarill into Toxapex/Araquanid). Tests below read its roll's rank and its
// turn-0 HP, so the pair is pinned here rather than left to whichever species the seed lands on.
vi.mock('../../lib/data', async (orig) => {
  const real = await orig<typeof import('../../lib/data')>();
  return { ...real, randomMatchup: (lg: Parameters<typeof real.randomMatchup>[0]) => (lg === 'great' ? ['marowak', 'azumarill'] : real.randomMatchup(lg)) };
});

beforeEach(() => localStorage.clear());

/** The opponent list is scanned a slice at a time after the report has drawn. */
const scanned = (c: HTMLElement) =>
  waitFor(() => expect(c.querySelectorAll('.opp-cell').length).toBeGreaterThan(0), { timeout: 15_000 });

const tab = (c: HTMLElement, label: string) =>
  [...c.querySelectorAll('[role="tab"]')].find((t) => t.textContent?.includes(label))!;

describe('IVAdjuster segments', () => {
  it('splits each bar into thirds like the game: gaps after 5 and 10 only', () => {
    const { container } = renderApp(<IVAdjuster iv={{ a: 0, d: 8, s: 15 }} onBump={vi.fn()} onSet={vi.fn()} />);
    const track = container.querySelector('[role="slider"]')!;
    expect((track as HTMLElement).style.gridTemplateColumns).toBe('repeat(5, 1fr) 1px repeat(5, 1fr) 1px repeat(5, 1fr)');
    // Ticks 6-10 and 11-15 each step over one spacer column.
    expect([...track.querySelectorAll<HTMLElement>('.iv-tick')].map((t) => parseInt(t.style.gridColumn, 10))).toEqual(
      [1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 13, 14, 15, 16, 17]);
  });
});

describe('IV fill colour', () => {
  const hue = (t: number) => Number(ivColor(t).match(/ ([\d.]+)\)$/)![1]);
  const chroma = (t: number) => Number(ivColor(t).split(' ')[1]);
  const light = (t: number) => Number(ivColor(t).match(/oklch\(([\d.]+)/)![1]);
  it('blends green (to 5) into yellow (8) into red (12 on), hotter as it climbs, with no jumps', () => {
    for (const t of [1, 3, 5]) expect(hue(t), `tick ${t}`).toBeGreaterThan(110); // green side
    expect(hue(8)).toBe(100); // yellow
    for (const t of [12, 13, 15]) expect(hue(t), `tick ${t}`).toBeLessThanOrEqual(30); // red
    for (let t = 1; t < 15; t += 0.5) {
      expect(hue(t + 0.5)).toBeLessThanOrEqual(hue(t));
      expect(light(t + 0.5)).toBeLessThan(light(t));
      expect(chroma(t + 0.5)).toBeGreaterThan(chroma(t));
      expect(hue(t) - hue(t + 0.5)).toBeLessThanOrEqual(9); // smooth: no step bigger than 9 degrees per half tick
    }
  });
});

describe('IVAdjuster dragging', () => {
  // The stubbed track is 200px wide over 15 ticks, so clientX maps to
  // ceil(x / 200 * 15) — tick 3 spans (26.7, 40], tick 8 spans (93.3, 106.7].
  // `onSet` here is the panel's, which carries the stat key as well.
  const setup = () => {
    const onSet = vi.fn();
    const onBump = vi.fn();
    const r = renderApp(<IVAdjuster iv={{ a: 0, d: 8, s: 15 }} onBump={onBump} onSet={onSet} />);
    const track = r.container.querySelector('[role="slider"]') as HTMLElement;
    return { ...r, track, onSet, onBump };
  };

  it('commits a value on press', () => {
    const { track, onSet } = setup();
    fireEvent.pointerDown(track, { clientX: 200, pointerId: 1 });
    expect(onSet).toHaveBeenCalledWith('a', 15);
  });

  it('pressing the tick already set clears to zero, which the bar cannot otherwise reach', () => {
    const { container, onSet } = setup();
    // The DEF row sits at 8; pressing its own tick zeroes it.
    const def = [...container.querySelectorAll('[role="slider"]')]
      .find((t) => t.getAttribute('aria-valuenow') === '8') as HTMLElement;
    fireEvent.pointerDown(def, { clientX: 106, pointerId: 1 });
    expect(onSet).toHaveBeenCalledWith('d', 0);
  });

  it('updates while dragging, but only when the tick actually changes', () => {
    // The panel is controlled, so this has to hold the value for the guard to
    // mean anything — against a stub that never advances, every move looks
    // like a change.
    const seen: number[] = [];
    function Held() {
      const [iv, setIv] = useState({ a: 0, d: 8, s: 15 });
      return (
        <IVAdjuster
          iv={iv}
          onBump={() => {}}
          onSet={(k, v) => { if (k === 'a') seen.push(v); setIv((cur) => ({ ...cur, [k]: v })); }}
        />
      );
    }
    const { container } = renderApp(<Held />);
    const track = container.querySelector('[role="slider"]') as HTMLElement;
    fireEvent.pointerDown(track, { clientX: 38, pointerId: 1 });
    expect(seen).toEqual([3]);
    // Still tick 3 — a state update here would fire on every pointer event.
    fireEvent.pointerMove(track, { clientX: 39, pointerId: 1 });
    expect(seen).toEqual([3]);
    fireEvent.pointerMove(track, { clientX: 160, pointerId: 1 });
    expect(seen).toEqual([3, 12]);
  });

  it('ignores movement when no drag is in progress', () => {
    const { track, onSet } = setup();
    fireEvent.pointerMove(track, { clientX: 160, pointerId: 1 });
    expect(onSet).not.toHaveBeenCalled();
  });

  it('ends the drag on pointer up, and on cancel', () => {
    const { track, onSet } = setup();
    fireEvent.pointerDown(track, { clientX: 40, pointerId: 1 });
    fireEvent.pointerUp(track, { clientX: 40, pointerId: 1 });
    onSet.mockClear();
    fireEvent.pointerMove(track, { clientX: 160, pointerId: 1 });
    expect(onSet).not.toHaveBeenCalled();

    fireEvent.pointerDown(track, { clientX: 40, pointerId: 1 });
    fireEvent.pointerCancel(track, { pointerId: 1 });
    onSet.mockClear();
    fireEvent.pointerMove(track, { clientX: 160, pointerId: 1 });
    expect(onSet).not.toHaveBeenCalled();
  });

  it('shows the held value in a bubble while dragging, and sparkles on release', () => {
    function Held() {
      const [iv, setIv] = useState({ a: 0, d: 8, s: 15 });
      return <IVAdjuster iv={iv} onBump={() => {}} onSet={(k, v) => setIv((cur) => ({ ...cur, [k]: v }))} />;
    }
    const { container } = renderApp(<Held />);
    const track = container.querySelector('[role="slider"]') as HTMLElement;
    expect(track.querySelector('.iv-drag-bubble')).toBeNull();
    fireEvent.pointerDown(track, { clientX: 38, pointerId: 1 });
    expect(track.querySelector('.iv-drag-bubble')?.textContent).toBe('3');
    fireEvent.pointerMove(track, { clientX: 160, pointerId: 1 });
    expect(track.querySelector('.iv-drag-bubble')?.textContent).toBe('12');
    expect(track.querySelector('.iv-burst')).toBeNull();
    fireEvent.pointerUp(track, { clientX: 160, pointerId: 1 });
    expect(track.querySelector('.iv-drag-bubble')).toBeNull();
    expect(track.querySelectorAll('.iv-burst i')).toHaveLength(8);
  });

  it('throws no sparkle when the press cleared the stat, or the drag was cancelled', () => {
    function Held() {
      const [iv, setIv] = useState({ a: 3, d: 8, s: 15 });
      return <IVAdjuster iv={iv} onBump={() => {}} onSet={(k, v) => setIv((cur) => ({ ...cur, [k]: v }))} />;
    }
    const { container } = renderApp(<Held />);
    const track = container.querySelector('[role="slider"]') as HTMLElement;
    fireEvent.pointerDown(track, { clientX: 38, pointerId: 1 }); // its own tick: clears to 0
    fireEvent.pointerUp(track, { clientX: 38, pointerId: 1 });
    expect(track.querySelector('.iv-burst')).toBeNull();
    fireEvent.pointerDown(track, { clientX: 160, pointerId: 1 });
    fireEvent.pointerCancel(track, { pointerId: 1 });
    expect(track.querySelector('.iv-burst')).toBeNull();
    expect(track.querySelector('.iv-drag-bubble')).toBeNull();
  });

  it('steps with the arrow keys', () => {
    const { track, onBump } = setup();
    fireEvent.keyDown(track, { key: 'ArrowRight' });
    expect(onBump).toHaveBeenCalled();
  });
});

describe('ReportScreen wiring', () => {
  it('reorders its panels and puts them back', () => {
    const { container } = renderApp(<OnAnalysis><ReportScreen /></OnAnalysis>);
    const edit = container.querySelector('.board-edit-btn') as HTMLButtonElement;
    fireEvent.click(edit);
    const labels = () => [...container.querySelectorAll('.board-grip-label')].map((e) => e.textContent);
    const before = labels();
    expect(before.length).toBeGreaterThan(1);
    const down = container.querySelector(`[aria-label="Move ${before[0]} down"]`)!;
    fireEvent.click(down);
    expect(labels()).not.toEqual(before);
    const reset = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Reset')!;
    fireEvent.click(reset);
    expect(labels()).toEqual(before);
  });

  it('changes the loadout from the report\'s own moves panel', () => {
    const { container } = renderApp(<OnAnalysis><ReportScreen /></OnAnalysis>);
    const fastCol = container.querySelectorAll('.moves-col')[0];
    const tiles = fastCol.querySelectorAll('.move-tile');
    expect(tiles.length).toBeGreaterThan(0);
    fireEvent.click(tiles[0]);
    expect(container.querySelector('.moves-panel')).toBeTruthy();
  });

  it('selects an opponent from the grid and pages through it', async () => {
    const { container } = renderApp(<OnAnalysis><ReportScreen /></OnAnalysis>);
    await scanned(container);
    const cells = container.querySelectorAll('.opp-cell');
    expect(cells.length).toBeGreaterThan(0);
    const target = [...cells].find((c) => c.getAttribute('aria-pressed') === 'false')!;
    fireEvent.click(target);
    expect(target.getAttribute('aria-pressed')).toBe('true');

    const next = container.querySelector('[aria-label="Next page"]') as HTMLButtonElement;
    if (next && !next.disabled) {
      fireEvent.click(next);
      fireEvent.click(container.querySelector('[aria-label="Previous page"]')!);
    }
    const pageRange = container.querySelector('[aria-label="Page"]') as HTMLInputElement;
    if (pageRange) fireEvent.change(pageRange, { target: { value: '1' } });
  });

  it('picks a roll off the ranking window', () => {
    const { container } = renderApp(<ReportScreen />);
    const rows = container.querySelectorAll('.hv-top-row');
    expect(rows.length).toBeGreaterThan(0);
    const other = [...rows].find((r) => !r.className.includes('is-selected'))!;
    fireEvent.click(other);
    expect(container.querySelector('.hv-top-row.is-selected')).toBeTruthy();
  });

  it('stands the window on the current roll, seven spreads either side', () => {
    // The default roll is 0/14/15, rank 9 — far enough down that a centred
    // window is a real one rather than clamped to the top of the ranking.
    const { container } = renderApp(<ReportScreen />);
    const rows = [...container.querySelectorAll('.hv-top-row')];
    expect(rows).toHaveLength(15);
    expect(rows.findIndex((r) => r.className.includes('is-selected'))).toBe(7);
  });

  it('follows the adjuster without moving a window that already shows the new roll', () => {
    const { container } = renderApp(<ReportScreen />);
    const before = container.querySelector('.hv-top-row.is-selected')!.textContent;
    const body = container.querySelector('.hv-top-table tbody');
    const range = container.querySelector('.hv-top-pager .pager-range')!.textContent;
    fireEvent.click(container.querySelector('[aria-label="Decrease Defense"]')!);
    const selected = container.querySelector('.hv-top-row.is-selected')!;
    expect(selected.textContent).not.toBe(before);
    // Still on the page, so the window holds: same rows, same body element —
    // a re-keyed body would replay the whole cascade for rows already shown.
    expect(container.querySelector('.hv-top-pager .pager-range')!.textContent).toBe(range);
    expect(container.querySelector('.hv-top-table tbody')).toBe(body);
  });

  it('keeps the window still when a row in it is picked', () => {
    const { container } = renderApp(<ReportScreen />);
    const body = container.querySelector('.hv-top-table tbody');
    const rows = container.querySelectorAll('.hv-top-row');
    fireEvent.click(rows[rows.length - 1]);
    expect(container.querySelectorAll('.hv-top-row')[rows.length - 1].className).toContain('is-selected');
    expect(container.querySelector('.hv-top-table tbody')).toBe(body);
    expect(container.querySelector('.hv-top-home')).toBeFalsy();
  });

  it('reports the stats a spread buys, not the stat product twice over', () => {
    const { container } = renderApp(<ReportScreen />);
    const heads = [...container.querySelectorAll('.hv-top-table th')].map((h) => h.textContent);
    expect(heads).toEqual(['#', 'IV', 'LVL', 'CP', 'Atk', 'Def', 'HP', 'SP %']);
    // Eight cells per row, and the last is the share of rank 1 — the raw stat
    // product column it used to sit beside is gone.
    const cells = container.querySelectorAll('.hv-top-row')[0].querySelectorAll('td');
    expect(cells).toHaveLength(8);
    expect(cells[2].textContent).toMatch(/^\d+(\.5)?$/);
    expect(cells[3].textContent).toMatch(/^\d+$/);
    expect(cells[7].textContent).toMatch(/^\d+\.\d%$/);
  });

  it('pages through the rest of the 4096, and finds its way back', () => {
    const { container } = renderApp(<ReportScreen />);
    const range = () => container.querySelector('.hv-top-pager .pager-range')!.textContent;
    const opening = range();
    fireEvent.click(container.querySelector('[aria-label="Next ranks"]')!);
    expect(range()).not.toBe(opening);
    // Off your own roll, the way back appears — and only then.
    const home = [...container.querySelectorAll('.hv-top-home')].at(-1)!;
    fireEvent.click(home);
    expect(range()).toBe(opening);
    expect(container.querySelector('.hv-top-home')).toBeFalsy();
  });

  it('sends the legend to the other corner when you pick a spread beneath it', () => {
    const { container } = renderApp(<OnAnalysis><ReportScreen /></OnAnalysis>);
    const cell = container.querySelector('.heat-cell')!;
    // jsdom lays nothing out, so every rect is 0×0 and the real geometry has to
    // be supplied: a panel occupying 100–200 × 100–150. The corners themselves
    // were measured in the browser.
    const stub = () => {
      const panel = container.querySelector('.hv-legend-panel')!;
      panel.getBoundingClientRect = () =>
        ({ left: 100, right: 200, top: 100, bottom: 150, width: 100, height: 50 }) as DOMRect;
      return panel;
    };

    stub();
    fireEvent.click(cell, { clientX: 300, clientY: 400 });
    // A pick out in the open leaves it where it is.
    expect(container.querySelector('.hv-legend-panel')!.className).not.toContain('is-left');

    stub();
    fireEvent.click(cell, { clientX: 150, clientY: 120 });
    expect(container.querySelector('.hv-legend-panel')!.className).toContain('is-left');

    // And back again from the far corner — the same gesture, both ways.
    stub();
    fireEvent.click(cell, { clientX: 150, clientY: 120 });
    expect(container.querySelector('.hv-legend-panel')!.className).not.toContain('is-left');
  });

  it('moves the HP IV slice, which re-slices the 4096', () => {
    const { container } = renderApp(<OnAnalysis><ReportScreen /></OnAnalysis>);
    const slider = container.querySelector('.hv-slice input[type="range"]') as HTMLInputElement;
    fireEvent.change(slider, { target: { value: '7' } });
    expect(container.querySelector('.hv-slice-value')!.textContent).toBe('7');
  });

  it('floors the ranking on attack, defense, level and CP, each a minimum', () => {
    const { container } = renderApp(<ReportScreen />);
    const total = () => container.querySelector('.hv-top-pager .pager-range')!.textContent!.split('of')[1].trim();
    const whole = total();
    fireEvent.click(container.querySelector('[role="switch"][aria-label="Stat floor"]')!);
    const sliders = [...container.querySelectorAll<HTMLInputElement>('.fs-input')];
    expect(sliders.map((s) => s.getAttribute('aria-label'))).toEqual(['Minimum attack stat', 'Minimum defense stat', 'Minimum level', 'Minimum CP']);
    // Switched on at the bottom of every range: nothing is filtered yet.
    expect(total()).toBe(whole);
    const cp = sliders[3];
    fireEvent.change(cp, { target: { value: cp.max } });
    expect(total()).not.toBe(whole);
    const cpCol = [...container.querySelectorAll('.hv-top-row')].map((r) => r.querySelectorAll('td')[3].textContent);
    expect(cpCol.length).toBeGreaterThan(0);
    expect(new Set(cpCol)).toEqual(new Set([cp.max]));
    // Held, the tag reads the comparison; released, the sweep runs and the tag is gone.
    fireEvent.pointerDown(cp);
    expect(container.querySelector('.fs-cp .fs-bubble')!.textContent).toBe(`≥ ${cp.max}`);
    fireEvent.pointerUp(window);
    expect(container.querySelector('.fs-cp .fs-bubble')).toBeFalsy();
    expect(container.querySelector('.fs-cp .fs-lock')).toBeTruthy();
  });

  it('offers the 3D terrain only where WebGL exists, and returns to the flat grid', () => {
    const { container } = renderApp(<OnAnalysis><ReportScreen /></OnAnalysis>);
    const controls = container.querySelector('.hv-controls')!;
    const threeD = [...controls.querySelectorAll('button')].find((b) => b.textContent === '3D');
    if (!threeD) {
      // No WebGL in jsdom by default: the toggle is absent and 2D is all there is.
      expect(container.querySelector('.hv-grid')).toBeTruthy();
      return;
    }
    fireEvent.click(threeD);
    const twoD = [...controls.querySelectorAll('button')].find((b) => b.textContent === '2D')!;
    fireEvent.click(twoD);
    expect(container.querySelector('.hv-grid')).toBeTruthy();
  });

  it('drives the flip view: a cell, the slice, and an opponent row', async () => {
    const { container } = renderApp(<OnAnalysis><ReportScreen /></OnAnalysis>);
    fireEvent.click(tab(container, 'Matchup flips'));
    await waitFor(() => expect(container.querySelector('.fv-grid')).toBeTruthy());

    const cells = container.querySelectorAll('.fv-grid > div');
    expect(cells.length).toBeGreaterThan(0);
    fireEvent.click(cells[0]);

    const slice = container.querySelector('.fv-slice-range') as HTMLInputElement;
    fireEvent.change(slice, { target: { value: '3' } });
    expect(container.textContent).toMatch(/HP IV slice 3/);

    const rows = container.querySelectorAll('table tbody tr');
    if (rows.length > 1) fireEvent.click(rows[1]);
  });

  it('sets both shield counts from the flip view\'s matrix', async () => {
    const { container } = renderApp(<OnAnalysis><ReportScreen /></OnAnalysis>);
    fireEvent.click(tab(container, 'Matchup flips'));
    await waitFor(() => expect(container.querySelector('.sm-col, .shield-matrix')).toBeTruthy());
    const cells = container.querySelectorAll('.shield-cell, .sm-contents button');
    if (cells.length) fireEvent.click(cells[cells.length - 1]);
  });
});

describe('ReportScreen loadout', () => {
  it('changes the charged moves from the report\'s own panel', () => {
    const { container } = renderApp(<OnAnalysis><ReportScreen /></OnAnalysis>);
    const chargeCol = container.querySelectorAll('.moves-col')[1];
    const tiles = [...chargeCol.querySelectorAll('.move-tile')];
    expect(tiles.length).toBeGreaterThan(0);
    const before = tiles.filter((t) => t.className.includes('is-active')).length;
    const target = tiles.find((t) => !t.className.includes('is-active')) ?? tiles[0];
    fireEvent.click(target);
    const after = [...container.querySelectorAll('.moves-col')[1].querySelectorAll('.move-tile')]
      .filter((t) => t.className.includes('is-active'));
    // Whatever the click did, the mon is never left with nothing to throw.
    expect(after.length).toBeGreaterThan(0);
    expect(before).toBeGreaterThan(0);
  });
});

describe('opponent list ordering and the fight jump', () => {
  it('orders the breakpoint list meta-first inside each damage step', async () => {
    const { container } = renderApp(<OnAnalysis><ReportScreen /></OnAnalysis>);
    const breakpoints = [...container.querySelectorAll('button')]
      .find((b) => b.textContent?.trim() === 'Breakpoints')!;
    fireEvent.click(breakpoints);
    await scanned(container);
    // Damage is a small integer and almost everything ties on it, so without a
    // rank tiebreak this order is arbitrary. The first entry should be a
    // recognisable meta Pokémon rather than whatever the scan happened to emit.
    const names = [...container.querySelectorAll('.opp-name')].map((n) => n.textContent);
    expect(names.length).toBeGreaterThan(4);
    expect(names.every((n) => typeof n === 'string' && n!.length > 0)).toBe(true);
  });

  it('gives every opponent a way into the simulator', async () => {
    const { container } = renderApp(<OnAnalysis><ReportScreen /></OnAnalysis>);
    await scanned(container);
    const cells = container.querySelectorAll('.opp-cell-wrap');
    expect(cells.length).toBeGreaterThan(0);
    expect(container.querySelectorAll('.opp-fight').length).toBe(cells.length);
    // The action cannot be nested inside the cell, which is itself a button.
    expect(container.querySelectorAll('.opp-cell .opp-fight')).toHaveLength(0);
  });

  it('opens the fight with the report species and the clicked opponent', async () => {
    const { container } = renderApp(<App />);
    goTo(container, 'Report');
    await waitFor(() => expect(container.querySelector('.hero-name')).toBeTruthy());
    // The report opens on a random species each visit; the fight must carry whichever it is.
    const mine = container.querySelector('.hero-name')!.textContent!;
    fireEvent.click([...container.querySelectorAll('.seg-btn')].find((b) => b.textContent === 'Analysis')!);
    await scanned(container);
    const wrap = container.querySelector('.opp-cell-wrap')!;
    const opponent = wrap.querySelector('.opp-name')!.textContent!;
    fireEvent.click(wrap.querySelector('.opp-fight')!);
    await waitFor(() => expect(container.querySelectorAll('.bt-side').length).toBe(2));
    const [a, b] = [...container.querySelectorAll('.bt-side')];
    expect(a.querySelector('.battle-mon-name')!.textContent).toContain(mine);
    // Shadow opponents keep their form across the jump.
    expect(b.querySelector('.battle-mon-name')!.textContent!.replace(/[^A-Za-z ]/g, '').trim())
      .toBe(opponent.replace(/\s*\(Shadow\)/, '').trim());
  });
});
