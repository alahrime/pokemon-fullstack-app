import { describe, it, expect } from 'vitest';
import { act, fireEvent, waitFor } from '@testing-library/react';
import { renderApp } from '../../test/render';
import { LandingScreen } from '../LandingScreen';
import { LEAGUES, displayName, speciesOf } from '../../lib/data';
import { summaryFor } from '../../lib/summary';
import { buildDust, dustLabel, dustToLevel } from '../../lib/dust';
import { dealtAfter } from '../MetaBoard';
import { fitMatrix } from '../../components/meta/MetaMatrix';
import { layoutWeb } from '../../components/meta/MetaWeb';
import { defenceOf } from '../../components/meta/TypeFacts';
import { keyMatchups, metaField, metaRows, META_N, pairRatings, ratingAt } from '../../lib/meta';

/**
 * The landing page is the live meta: three league panels, then the chosen
 * league's ranking dealt as cards, with the head of the meta fought against
 * itself. jsdom lays nothing out, so these are structural; the look was
 * checked in the browser.
 */

const board = async (c: HTMLElement) => waitFor(() => {
  const b = c.querySelector('.meta-board');
  if (!b) throw new Error('board not loaded');
  return b as HTMLElement;
}, { timeout: 10_000 });

describe('league panels', () => {
  it('offer every league, each holding its own current top three', () => {
    const { container } = renderApp(<LandingScreen />);
    const panels = [...container.querySelectorAll('.lg-panel')];
    expect(panels.map((p) => p.getAttribute('data-league'))).toEqual(LEAGUES.map((l) => l.id));
    for (const p of panels) {
      const id = p.getAttribute('data-league') as (typeof LEAGUES)[number]['id'];
      expect(p.querySelectorAll('.lg-panel-mon')).toHaveLength(Math.min(3, summaryFor(id).featured.length));
    }
  });
});

describe('the live board', () => {
  it('deals the ranking as an ordered podium then an ordered grid, in ranking order', async () => {
    const { container } = renderApp(<LandingScreen />);
    const b = await board(container);
    const podium = b.querySelector('ol.meta-podium')!;
    const grid = b.querySelector('ol.meta-grid')!;
    expect(podium.querySelectorAll(':scope > li')).toHaveLength(3);
    expect(grid.getAttribute('start')).toBe('4');
    const refs = [...b.querySelectorAll('.mc')].map((m) => m.getAttribute('data-ref'));
    expect(refs).toEqual(metaRows('great', 'overall').slice(0, refs.length).map((r) => r.ref));
    // A leaderboard may hold two forms of one species; it must not be de-duplicated into a team.
    expect(new Set(refs).size).toBe(refs.length);
  });

  it('re-orders by the chosen role', async () => {
    const { container } = renderApp(<LandingScreen />);
    const b = await board(container);
    fireEvent.click([...b.querySelectorAll('.seg-btn')].find((x) => /Closers/.test(x.textContent ?? ''))!);
    const first = b.querySelector('.mc')!.getAttribute('data-ref');
    expect(first).toBe(metaRows('great', 'closers')[0].ref);
  });

  it('names every type in the makeup bar, and speaks the shield options in full', async () => {
    const { container } = renderApp(<LandingScreen />);
    const b = await board(container);
    // The bar is hidden from assistive tech, so a segment missing from the list would be missing outright.
    expect(b.querySelectorAll('.meta-share-key')).toHaveLength(b.querySelectorAll('.meta-share-seg').length);
    const shields = b.querySelector('[role="group"][aria-label="Shields"]')!;
    expect([...shields.querySelectorAll('.seg-btn')].map((x) => x.getAttribute('aria-label'))).toEqual([
      'All: averaged over 0, 1 and 2 shields', '0 shields each', '1 shield each', '2 shields each',
    ]);
  });

  it('deals whole rows, so no card is left alone on the last one', async () => {
    const { container } = renderApp(<LandingScreen />);
    const b = await board(container);
    // jsdom has no layout, so the board assumes three columns.
    const dealt = () => b.querySelectorAll('.meta-grid > li').length;
    const deal = () => [...b.querySelectorAll<HTMLButtonElement>('.meta-more .btn')].find((x) => /Deal/.test(x.textContent ?? ''));
    let before = 0;
    for (let k = 0; k < 5; k++) {
      expect(dealt() % 3).toBe(0);
      expect(dealt() - before).toBe(30);
      before = dealt();
      fireEvent.click(deal()!);
    }
    // Past the 120 the table used to stop at.
    expect(dealt()).toBe(180);
  });

  it('puts damage and energy on each move, and explains it in one tooltip that Escape dismisses', async () => {
    const { container } = renderApp(<LandingScreen />);
    const b = await board(container);
    const move = b.querySelector('.mc-move:not(.pc-move-fast)')!;
    expect(move.textContent).toMatch(/[\d.]+ dmg\d+ energy/);
    fireEvent.pointerOver(move);
    const tip = document.body.querySelector('[role="tooltip"]')!;
    expect(tip.textContent).toContain(move.querySelector('.pc-move-name')!.textContent);
    expect(tip.textContent).toContain('Damage / energy');
    fireEvent.pointerOver(b.querySelector('.mc-type')!);
    expect(document.body.querySelectorAll('[role="tooltip"]')).toHaveLength(1);
    expect(document.body.querySelector('[role="tooltip"]')!.textContent).toContain('Weak to');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
  });

  it('draws a scene for every card, from its own typing', async () => {
    const { container } = renderApp(<LandingScreen />);
    const b = await board(container);
    for (const c of b.querySelectorAll('.mc')) expect(c.querySelector('.ts')!.getAttribute('data-scene')).toBe(speciesOf(c.getAttribute('data-ref')!)!.types.join('/'));
  });

  it('opens a dossier with the full key-wins and key-losses grids, and walks the field from it', async () => {
    const { container } = renderApp(<LandingScreen />);
    const b = await board(container);
    const top = b.querySelector('.mc.is-p1') as HTMLElement;
    const ref = top.getAttribute('data-ref')!;
    fireEvent.click(top);
    const dossier = document.body.querySelector('.dossier')!;
    expect(dossier).toBeTruthy();
    const km = keyMatchups('great', ref, metaField('great'), 'avg');
    const wins = dossier.querySelectorAll('.km-group.is-win .km-tile');
    const losses = dossier.querySelectorAll('.km-group.is-loss .km-tile');
    // The whole grid, not a top five.
    expect(wins.length).toBe(km.wins.length);
    expect(losses.length).toBe(km.losses.length);
    expect(wins.length + losses.length + km.draws).toBe(META_N - 1);

    // Tapping an opponent re-centres the dossier on it.
    const opp = km.losses[0] ?? km.wins[0];
    fireEvent.click(losses[0] ?? wins[0]);
    expect(document.body.querySelector('#dossier-title')!.textContent).toBe(displayName(opp.ref));
    // And the walk is consistent: what beat the first now lists it among its wins.
    if (km.losses[0]) expect(keyMatchups('great', opp.ref, metaField('great'), 'avg').wins.some((w) => w.ref === ref)).toBe(true);

    act(() => { fireEvent.keyDown(window, { key: 'Escape' }); });
    expect(document.body.querySelector('.dossier')).toBeNull();
  });

  it('draws the matrix and the counter web over the same cells', async () => {
    const { container } = renderApp(<LandingScreen />);
    const b = await board(container);
    fireEvent.click([...b.querySelectorAll('.seg-btn')].find((x) => /Matrix/.test(x.textContent ?? ''))!);
    await waitFor(() => expect(b.querySelector('.meta-sim.is-ready')).not.toBeNull(), { timeout: 15_000 });
    const field = metaField('great');
    const v = ratingAt(pairRatings('great', field[0], field[1]), 'avg');
    // The cells are a canvas, so the readout is where a cell can be read: first press lands on 0,0, the next steps right.
    const stage = b.querySelector('.mm-stage')!;
    fireEvent.keyDown(stage, { key: 'ArrowRight' });
    fireEvent.keyDown(stage, { key: 'ArrowRight' });
    expect(b.querySelector('.mm-readout .mm-chip')!.textContent).toBe(String(v));
    expect(b.querySelectorAll('.mm-heads.is-row .mm-head')).toHaveLength(24);

    fireEvent.click([...b.querySelectorAll('.seg-btn')].find((x) => /Counter web/.test(x.textContent ?? ''))!);
    expect(b.querySelectorAll('.mw-node')).toHaveLength(24);
    expect(b.querySelectorAll('.mw-edge.is-counter').length).toBeGreaterThan(0);

    // The slider resizes both, by drag or by step, and stops at its ends.
    const slider = b.querySelector<HTMLInputElement>('.fz-range')!;
    expect(slider.max).toBe('200');
    fireEvent.change(slider, { target: { value: '8' } });
    await waitFor(() => expect(b.querySelectorAll('.mw-node')).toHaveLength(8));
    fireEvent.click(b.querySelector('[aria-label="Show 10 fewer"]')!);
    await waitFor(() => expect(b.querySelectorAll('.mw-node')).toHaveLength(5));
    expect(b.querySelector<HTMLButtonElement>('[aria-label="Show 10 fewer"]')!.disabled).toBe(true);
  }, 20_000);
});

describe('pair ratings', () => {
  it('are mirrored, and a mirror match is a draw', () => {
    const [a, b] = metaField('great');
    const ab = pairRatings('great', a, b);
    const ba = pairRatings('great', b, a);
    ab.forEach((x, i) => expect(x + ba[i]).toBe(1000));
    expect(pairRatings('great', a, a)).toEqual([500, 500, 500]);
  });
});

it.each([5, 24, 33, 73, 121, 200])('lays %i nodes out on the web without two touching, inside the frame', (n) => {
  const { at, node, c } = layoutWeb(n);
  let near = Infinity;
  at.forEach(([x, y], i) => {
    expect(Math.min(x, y, c * 2 - x, c * 2 - y)).toBeGreaterThan(node);
    for (const [u, v] of at.slice(i + 1)) near = Math.min(near, Math.hypot(x - u, y - v));
  });
  expect(node).toBeGreaterThanOrEqual(12);
  expect(near).toBeGreaterThan(node * 2);
});

it('fits all 200 across a desktop, and scrolls on touch rather than shrink past a fingertip', () => {
  for (const w of [1392, 1857]) { const f = fitMatrix(w, 200, false); expect(f.head + f.cell * 200).toBeLessThanOrEqual(w); }
  expect(fitMatrix(1857, 24, false)).toMatchObject({ cell: 56, tiers: 1 });
  expect(fitMatrix(340, 200, true).cell).toBe(20);
});

it('deals about 30 at a time in whole rows, and ends with every card down', () => {
  for (const cols of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const left = 1150;
    let deals = 1;
    for (; dealtAfter(deals, cols, left) < left; deals++) {
      const step = dealtAfter(deals, cols, left) - dealtAfter(deals - 1, cols, left);
      expect(step % cols).toBe(0);
      expect(step).toBeGreaterThanOrEqual(30);
      expect(step).toBeLessThan(30 + cols);
    }
    expect(dealtAfter(deals + 1, cols, left)).toBe(left);
  }
});

it('prices a build from the power-up table, the IVs and the second move', () => {
  // The totals players know: 270k to 40, 520k to 50, a fifth more for a Shadow, and nothing for a Best Buddy's 51.
  expect([dustToLevel(1), dustToLevel(20), dustToLevel(40), dustToLevel(50), dustToLevel(51)]).toEqual([0, 45_000, 270_000, 520_000, 520_000]);
  expect(dustToLevel(50, true)).toBe(624_000);
  for (const ref of metaField('great')) {
    const d = buildDust(ref, 'great');
    expect(d.min).toBeLessThanOrEqual(d.max);
    expect(d.maxLevel).toBeLessThanOrEqual(50);
  }
  // No cap in Master, so every spread runs to 50 and there is no range.
  const m = buildDust(metaField('master')[0], 'master');
  expect(m.min).toBe(m.max);
  expect(dustLabel({ min: 119_600, max: 147_000 })).toBe('120–147k');
});

it('reads a dual typing as one defence', () => {
  const { weak, resist } = defenceOf(['fire', 'flying']);
  expect(weak[0]).toEqual({ type: 'rock', mult: 1.6 * 1.6 });
  expect(weak.map((w) => w.type).sort()).toEqual(['electric', 'rock', 'water']);
  expect(resist.map((w) => w.type)).toContain('ground');
});
