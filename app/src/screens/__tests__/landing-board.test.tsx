import { describe, it, expect } from 'vitest';
import { act, fireEvent, waitFor } from '@testing-library/react';
import { renderApp } from '../../test/render';
import { LandingScreen } from '../LandingScreen';
import { LEAGUES, displayName, speciesOf } from '../../lib/data';
import { summaryFor } from '../../lib/summary';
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
    while (deal()) {
      expect(dealt() % 3).toBe(0);
      expect(dealt()).toBeGreaterThan(before);
      before = dealt();
      fireEvent.click(deal()!);
    }
    expect(dealt() % 3).toBe(0);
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
    await waitFor(() => expect(b.querySelector('.mm-cell.is-pending')).toBeNull(), { timeout: 15_000 });
    const field = metaField('great');
    const v = ratingAt(pairRatings('great', field[0], field[1]), 'avg');
    expect(b.querySelectorAll('.mm-grid .mm-row')[0].querySelectorAll('.mm-cell')[1].textContent).toBe(String(v));
    fireEvent.click([...b.querySelectorAll('.seg-btn')].find((x) => /Counter web/.test(x.textContent ?? ''))!);
    expect(b.querySelectorAll('.mw-node')).toHaveLength(24);
    expect(b.querySelectorAll('.mw-edge.is-counter').length).toBeGreaterThan(0);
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

it('reads a dual typing as one defence', () => {
  const { weak, resist } = defenceOf(['fire', 'flying']);
  expect(weak[0]).toEqual({ type: 'rock', mult: 1.6 * 1.6 });
  expect(weak.map((w) => w.type).sort()).toEqual(['electric', 'rock', 'water']);
  expect(resist.map((w) => w.type)).toContain('ground');
});
