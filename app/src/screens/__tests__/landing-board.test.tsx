import { describe, it, expect } from 'vitest';
import { act, fireEvent, waitFor } from '@testing-library/react';
import { renderApp } from '../../test/render';
import { LandingScreen } from '../LandingScreen';
import App from '../../App';
import { displayName, parseRef, speciesOf } from '../../lib/data';
import { buildDust, dustLabel, dustToLevel } from '../../lib/dust';
import { dealtAfter } from '../MetaBoard';
import { miniSize } from '../../components/meta/TipLayer';
import { layoutWeb } from '../../components/meta/MetaWeb';
import { defenceOf } from '../../components/meta/TypeFacts';
import { keyMatchups, metaField, metaRows, META_N, pairRatings, searchRows } from '../../lib/meta';

/**
 * The landing page is the live meta: the chosen
 * league's ranking dealt as cards, with the head of the meta fought against
 * itself. jsdom lays nothing out, so these are structural; the look was
 * checked in the browser.
 */

const board = async (c: HTMLElement) => waitFor(() => {
  const b = c.querySelector('.meta-board');
  if (!b) throw new Error('board not loaded');
  return b as HTMLElement;
}, { timeout: 10_000 });

describe('the card filter', () => {
  const home = async () => {
    window.location.hash = '#/';
    const { container } = renderApp(<App />);
    const b = await board(container);
    const input = container.querySelector<HTMLInputElement>('.meta-controls .deck-search input')!;
    const type = (value: string) => fireEvent.change(input, { target: { value } });
    const refs = () => [...b.querySelectorAll('.mc')].map((m) => m.getAttribute('data-ref')!);
    return { container, b, type, refs };
  };

  it('filters the cards, which keep their true ranks, and clearing brings the deck back', async () => {
    const { container, b, type, refs } = await home();
    const all = refs();
    const at = 150;
    const { ref } = metaRows('great', 'overall')[at];
    type(displayName(ref));
    await waitFor(() => expect(refs()).toContain(ref));
    expect(refs().length).toBeLessThan(all.length);
    expect(b.querySelector(`.mc[data-ref="${ref}"] .mc-rank`)!.textContent).toBe(`#${at + 1}`);
    fireEvent.click(container.querySelector('[aria-label="Clear search"]')!);
    await waitFor(() => expect(refs()).toEqual(all));
  });

  it('brings the cards back from the counter web', async () => {
    const { b, type, refs } = await home();
    fireEvent.click([...b.querySelectorAll('.seg-btn')].find((x) => /Counter web/.test(x.textContent ?? ''))!);
    expect(refs()).toHaveLength(0);
    type('water');
    await waitFor(() => expect(refs().length).toBeGreaterThan(0));
    for (const r of refs()) expect(speciesOf(r)!.types).toContain('water');
  });

  it('says when nothing matches, and offers the Megas that would', async () => {
    const { b, type, refs } = await home();
    type('mega falinks');
    await waitFor(() => expect(b.querySelector('.meta-none')).toBeTruthy());
    fireEvent.click([...b.querySelectorAll('.meta-none .btn')].find((x) => /Include Megas/.test(x.textContent ?? ''))!);
    await waitFor(() => expect(refs()).toEqual(['falinks_mega']));
  });

  it('is not the nav search, which offers a grid of every Pokémon and opens the report', async () => {
    const { container, refs } = await home();
    const all = refs();
    const nav = container.querySelector<HTMLInputElement>('.cmd-nav .nav-search input')!;
    fireEvent.focus(nav);
    // Barred from every league, so only a search over the whole roster has it.
    fireEvent.change(nav, { target: { value: 'shedinja' } });
    const row = await waitFor(() => {
      const hit = [...container.querySelectorAll('.nav-search .search-grid .search-row')].find((x) => /Shedinja/.test(x.textContent ?? ''));
      if (!hit) throw new Error('no Shedinja');
      return hit;
    });
    expect(refs()).toEqual(all);
    fireEvent.mouseDown(row);
    fireEvent.click(row);
    await waitFor(() => expect(container.querySelector('.report-frame')).toBeTruthy());
    expect(container.querySelector('.report-frame')!.textContent).toContain('Shedinja');
    expect(container.querySelector('.nav-search')).toBeNull();
  });
});

it('searches cards, not species: a Shadow is its own card', () => {
  const rows = metaRows('great', 'overall');
  const shadows = searchRows(rows, 'shadow');
  expect(shadows.map((r) => r.ref)).toEqual(rows.filter((r) => parseRef(r.ref).shadow).map((r) => r.ref));
  expect(searchRows(rows, '!shadow')).toHaveLength(rows.length - shadows.length);
  expect(searchRows(rows, '  ')).toHaveLength(rows.length);
});

describe('the live board', () => {
  it('deals the ranking as one ordered list, in ranking order, the first three marked', async () => {
    const { container } = renderApp(<LandingScreen />);
    const b = await board(container);
    expect(b.querySelectorAll('ol')).toHaveLength(1);
    expect([...b.querySelectorAll('.mc.is-podium')].map((m) => m.querySelector('.mc-rank')!.textContent)).toEqual(['#1', '#2', '#3']);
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

  it('names every type in the makeup bar once, with its share, and offers no shield switch', async () => {
    const { container } = renderApp(<LandingScreen />);
    const b = await board(container);
    const segs = [...b.querySelectorAll('.meta-share-seg')];
    for (const s of segs) expect(s.textContent).toMatch(new RegExp(`^${(s as HTMLElement).dataset.tip!.split('|')[1]}\\d+%$`));
    expect(b.querySelectorAll('[data-tip^="share|"]')).toHaveLength(new Set(segs.map((s) => s.textContent!.replace(/\d+%/, ''))).size);
    expect(b.querySelector('[role="group"][aria-label="Shields"]')).toBeNull();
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
    fireEvent.pointerOver(b.querySelector('.mc-attr')!);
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
    expect([...dossier.querySelectorAll('[aria-label="Shields"] .seg-btn')].map((x) => x.getAttribute('title'))).toEqual([
      'All: averaged over 0, 1 and 2 shields', '0 shields each', '1 shield each', '2 shields each',
    ]);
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

  const openWeb = async () => {
    localStorage.clear();
    const { container } = renderApp(<LandingScreen />);
    const b = await board(container);
    fireEvent.click([...b.querySelectorAll('.seg-btn')].find((x) => /Counter web/.test(x.textContent ?? ''))!);
    await waitFor(() => expect(b.querySelector('.meta-sim.is-ready')).not.toBeNull(), { timeout: 15_000 });
    return b;
  };
  const names = (b: HTMLElement) => [...b.querySelectorAll('.mw-node')].map((n) => n.getAttribute('aria-label')!);
  const dialog = () => waitFor(() => {
    const d = document.body.querySelector<HTMLElement>('[role="alertdialog"]');
    if (!d) throw new Error('no dialog');
    return d;
  });
  const press = (d: HTMLElement, re: RegExp) => fireEvent.click([...d.querySelectorAll('button')].find((x) => re.test(x.textContent ?? ''))!);

  it('offers cards and the counter web, and fills the web in from the ranking by slider or step', async () => {
    const b = await openWeb();
    expect([...b.querySelectorAll('[role="group"][aria-label="View"] .seg-btn')].map((x) => x.textContent)).toEqual(['Cards', 'Counter web']);
    expect(b.querySelectorAll('.mw-node')).toHaveLength(24);
    expect(b.querySelectorAll('.mw-edge.is-counter').length).toBeGreaterThan(0);
    const slider = b.querySelector<HTMLInputElement>('.fz-range')!;
    expect(slider.max).toBe('200');
    fireEvent.change(slider, { target: { value: '8' } });
    await waitFor(() => expect(b.querySelectorAll('.mw-node')).toHaveLength(8));
    fireEvent.click(b.querySelector('[aria-label="Show 10 fewer"]')!);
    await waitFor(() => expect(b.querySelectorAll('.mw-node')).toHaveLength(0));
    expect(b.querySelector<HTMLButtonElement>('[aria-label="Show 10 fewer"]')!.disabled).toBe(true);
    expect(b.querySelector('.mw-center')!.textContent).toContain('empty');
  }, 20_000);

  it('adds any legal pick from the search, at its own rank', async () => {
    const b = await openWeb();
    const pick = metaRows('great', 'overall')[150].ref;
    const input = b.querySelector<HTMLInputElement>('.wc-search input')!;
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: displayName(pick) } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(names(b)).toContain(`#151 ${displayName(pick)}`));
    expect(names(b)).toHaveLength(25);
    expect(b.querySelector('.wc [role="status"]')!.textContent).toBe(`${displayName(pick)} added to the web`);
    // Shrinking the ranking's share leaves the hand pick standing.
    fireEvent.change(b.querySelector('.fz-range')!, { target: { value: '0' } });
    await waitFor(() => expect(names(b)).toEqual([`#151 ${displayName(pick)}`]));
  }, 20_000);

  it('warns before taking one out, and only a yes does it', async () => {
    const b = await openWeb();
    const second = displayName(metaField('great')[1]);
    const x = b.querySelector<HTMLElement>(`[aria-label="Remove ${second} from the web"]`)!;
    fireEvent.click(x);
    press(await dialog(), /Cancel/);
    await waitFor(() => expect(document.body.querySelector('[role="alertdialog"]')).toBeNull());
    expect(b.querySelectorAll('.mw-node')).toHaveLength(24);
    fireEvent.click(x);
    press(await dialog(), /^Remove/);
    await waitFor(() => expect(names(b)).not.toContain(`#2 ${second}`));
    expect(b.querySelectorAll('.mw-node')).toHaveLength(23);
    // Those left keep their true ranks.
    expect(names(b)[1]).toMatch(/^#3 /);

    fireEvent.keyDown(b.querySelector('.mw-node')!, { key: 'Delete' });
    press(await dialog(), /^Remove/);
    await waitFor(() => expect(b.querySelectorAll('.mw-node')).toHaveLength(22));

    fireEvent.click([...b.querySelectorAll('.wc-actions .btn')].find((e) => e.textContent === 'Clear all')!);
    press(await dialog(), /^Clear/);
    await waitFor(() => expect(b.querySelectorAll('.mw-node')).toHaveLength(0));
    fireEvent.click([...b.querySelectorAll('.wc-actions .btn')].find((e) => e.textContent === 'Reset')!);
    press(await dialog(), /^Reset/);
    await waitFor(() => expect(b.querySelectorAll('.mw-node')).toHaveLength(24));
  }, 20_000);

  it('previews who is a type from the makeup bar, growing as more cards are dealt', async () => {
    const { container } = renderApp(<LandingScreen />);
    const b = await board(container);
    const seg = b.querySelector<HTMLElement>('.meta-share-seg')!;
    const type = seg.dataset.tip!.split('|')[1];
    const check = () => {
      fireEvent.pointerOver(seg);
      const tip = document.body.querySelector('[role="tooltip"]')!;
      const n = [...b.querySelectorAll('.mc')].filter((c) => speciesOf(c.getAttribute('data-ref')!)!.types.includes(type)).length;
      expect(tip.querySelectorAll('.tip-mons img')).toHaveLength(n);
      expect(tip.textContent).not.toContain('Weak to');
      fireEvent.keyDown(window, { key: 'Escape' });
      return n;
    };
    const before = check();
    fireEvent.click([...b.querySelectorAll('.meta-more .btn')].find((x) => /Deal/.test(x.textContent ?? ''))!);
    expect(check()).toBeGreaterThan(before);
    expect(miniSize(100)).toBeLessThan(miniSize(5));
  });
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
