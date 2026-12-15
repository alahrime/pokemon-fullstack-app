import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fireEvent, waitFor, within } from '@testing-library/react';
import { renderApp } from '../../test/render';
import { BattleScreen } from '../BattleScreen';

// The opening matchup is a seeded draw from the Great pool, so it moves whenever the pool does (the PvPoke refresh that
// released Pyukumuku turned Marowak/Azumarill into Toxapex/Araquanid). Tests below read its roll's rank and its
// turn-0 HP, so the pair is pinned here rather than left to whichever species the seed lands on.
vi.mock('../../lib/data', async (orig) => {
  const real = await orig<typeof import('../../lib/data')>();
  return { ...real, randomMatchup: (lg: Parameters<typeof real.randomMatchup>[0]) => (lg === 'great' ? ['marowak', 'azumarill'] : real.randomMatchup(lg)) };
});

beforeEach(() => localStorage.clear());

/** The two Side panels, in the order they are rendered. */
const sides = (c: HTMLElement) => [...c.querySelectorAll('.bt-side')] as HTMLElement[];

/** Put a known Pokémon on a side, since the screen now opens on a random one. */
async function setSpecies(side: HTMLElement, name: string) {
  const input = side.querySelector('.species-search input') as HTMLInputElement;
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: name } });
  const row = await waitFor(() => {
    const r = [...side.querySelectorAll('.search-row')]
      .find((x) => new RegExp(`^${name}$`, 'i').test(x.textContent?.trim().split('\n')[0] ?? ''))
      ?? [...side.querySelectorAll('.search-row')].find((x) => new RegExp(name, 'i').test(x.textContent ?? ''));
    if (!r) throw new Error(`no ${name}`);
    return r;
  });
  fireEvent.mouseDown(row);
  await waitFor(() => expect(side.textContent).toMatch(new RegExp(name, 'i')));
}

describe('BattleScreen — per-side controls', () => {
  it('renders one control panel per side', () => {
    const { container } = renderApp(<BattleScreen />);
    expect(sides(container)).toHaveLength(2);
  });

  it('sets each side\'s shield count independently', () => {
    const { container } = renderApp(<BattleScreen />);
    const [a, b] = sides(container);
    const zeroA = within(a).getByRole('button', { name: '0 shields' });
    fireEvent.click(zeroA);
    expect(zeroA.className).toMatch(/is-active/);
    // The other side is untouched — the two counts are separate settings.
    const zeroB = within(b).getByRole('button', { name: '0 shields' });
    expect(zeroB.className).not.toMatch(/is-active/);
    fireEvent.click(zeroB);
    expect(zeroB.className).toMatch(/is-active/);
  });

  it('sets starting energy from the slider', () => {
    const { container } = renderApp(<BattleScreen />);
    const [a] = sides(container);
    const range = a.querySelector('input[type="range"]') as HTMLInputElement;
    fireEvent.change(range, { target: { value: '50' } });
    // The readout is the raw figure against the cap now, with the fast-move
    // count under it — a percentage was never the unit energy arrives in.
    expect(a.querySelector('.bt-energy-read')!.textContent).toBe('50/100');
    expect(range.value).toBe('50');
  });

  it('fields a charged move the league does not rate', () => {
    const { container } = renderApp(<BattleScreen />);
    const [a] = sides(container);
    // The panel used to offer only the two RATED charged moves, as chips that
    // could be switched off — a third move could not be fielded at all.
    const chargeCol = a.querySelectorAll('.moves-col')[1];
    fireEvent.click(chargeCol.querySelector('.move-picker-btn')!);
    const rows = [...chargeCol.querySelectorAll('.move-picker-row')];
    expect(rows.length).toBeGreaterThan(2);
    const unrated = rows.find((r) => !r.className.includes('is-active'))!;
    const name = unrated.querySelector('.move-picker-name')!.textContent!;
    fireEvent.click(unrated);
    const equipped = [...chargeCol.querySelectorAll('.move-tile')].map((t) => t.textContent ?? '');
    expect(equipped.some((t) => t.includes(name))).toBe(true);
  });

  it('re-runs the fight when a side changes its charged moves', async () => {
    // Pinned rather than left to the opening draw: the screen now starts on a
    // random matchup, and plenty of pairs are decided by something other than
    // the charged move, which would make this pass or fail by luck. This is
    // the pair the behaviour was first confirmed on in the browser — giving
    // Lickilicky Earthquake turns a 5% loss into a 7% win.
    const { container } = renderApp(<BattleScreen />);
    await setSpecies(sides(container)[0], 'azumarill');
    await setSpecies(sides(container)[1], 'lickilicky');

    const before = container.querySelector('.bt-winner')!.textContent! +
      container.querySelector('.bt-margin')!.textContent!;
    const chargeCol = sides(container)[1].querySelectorAll('.moves-col')[1];
    fireEvent.click(chargeCol.querySelector('.move-picker-btn')!);
    const unrated = [...chargeCol.querySelectorAll('.move-picker-row')]
      .find((r) => !r.className.includes('is-active'))!;
    expect(unrated).toBeTruthy();
    fireEvent.click(unrated);
    const after = container.querySelector('.bt-winner')!.textContent! +
      container.querySelector('.bt-margin')!.textContent!;
    expect(after).not.toBe(before);
  });

  it('picks a different fast move', () => {
    const { container } = renderApp(<BattleScreen />);
    const [a] = sides(container);
    const browse = a.querySelector('.move-picker-btn') as HTMLButtonElement;
    if (browse) {
      fireEvent.click(browse);
      expect(browse.getAttribute('aria-expanded')).toBe('true');
      const rows = a.querySelectorAll('.move-picker-row');
      const notActive = [...rows].find((r) => !r.className.includes('is-active'));
      if (notActive) {
        const name = notActive.querySelector('.move-picker-name')!.textContent;
        fireEvent.click(notActive);
        expect(a.textContent).toContain(name);
      }
    } else {
      // Fewer than two fast moves: the chips are the whole control.
      const chips = a.querySelectorAll('.chip-btn');
      expect(chips.length).toBeGreaterThan(0);
    }
  });

  it('filters the move browser and says when nothing matches', () => {
    const { container } = renderApp(<BattleScreen />);
    const [a] = sides(container);
    const browse = a.querySelector('.move-picker-btn') as HTMLButtonElement;
    if (!browse) return;
    fireEvent.click(browse);
    const input = a.querySelector('.move-picker-input') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'zzzznope' } });
    expect(a.querySelector('.move-picker-empty')).toBeTruthy();
    fireEvent.change(input, { target: { value: '' } });
    expect(a.querySelectorAll('.move-picker-row').length).toBeGreaterThan(0);
  });

  it('closes the move browser on Escape', () => {
    const { container } = renderApp(<BattleScreen />);
    const [a] = sides(container);
    const browse = a.querySelector('.move-picker-btn') as HTMLButtonElement;
    if (!browse) return;
    fireEvent.click(browse);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(browse.getAttribute('aria-expanded')).toBe('false');
  });

  it('adjusts an IV with the stepper and re-runs the fight', () => {
    const { container } = renderApp(<BattleScreen />);
    const [a] = sides(container);
    const before = a.textContent;
    // The side opens on its default roll, which is usually rank 1 — so the
    // first stepper may be pinned (attack 0 cannot decrease). Drive one that
    // is actually live.
    const steppers = [...a.querySelectorAll('.iv-step')] as HTMLButtonElement[];
    expect(steppers.length).toBeGreaterThan(0);
    const live = steppers.find((b) => !b.disabled)!;
    expect(live).toBeTruthy();
    fireEvent.click(live);
    expect(a.textContent).not.toBe(before);
  });

  it('changes a side\'s Pokémon through its search', async () => {
    const { container } = renderApp(<BattleScreen />);
    const [a] = sides(container);
    const input = a.querySelector('.species-search input') as HTMLInputElement;
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'skarmory' } });
    const row = await waitFor(() => {
      const r = [...a.querySelectorAll('.search-row')].find((x) => /skarmory/i.test(x.textContent ?? ''));
      if (!r) throw new Error('no Skarmory');
      return r;
    });
    fireEvent.mouseDown(row);
    await waitFor(() => expect(a.textContent).toMatch(/Skarmory/i));
  });
});

describe('BattleScreen — the fight itself', () => {
  it('switches charge timing between optimised (the default) and immediate', () => {
    const { container } = renderApp(<BattleScreen />);
    const optimised = container.querySelector('.battle-timing .form-opt-buddy') as HTMLButtonElement;
    // Optimised is the default because it is what PvPoke's engine does
    // (optimizeMoveTiming = true in its Pokemon.js).
    expect(optimised.getAttribute('aria-pressed')).toBe('true');
    expect(optimised.title).toMatch(/PvPoke’s engine times its throws this way/);
    const immediate = container.querySelector('.battle-timing .form-opt-normal') as HTMLButtonElement;
    expect(immediate.title).toMatch(/not how PvPoke’s engine plays/);
    fireEvent.click(immediate);
    expect(immediate.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(optimised);
    expect(optimised.getAttribute('aria-pressed')).toBe('true');
  });

  it('selects a shield combination from the matrix', () => {
    const { container } = renderApp(<BattleScreen />);
    const cells = container.querySelectorAll('.bt-matrix tbody td');
    expect(cells.length).toBe(9);
    const before = container.querySelector('.bt-margin')!.textContent;
    fireEvent.click(cells[8]);
    expect(container.querySelector('.bt-margin')!.textContent).not.toBe(before);
  });

  it('reports a winner and counts the combinations they take', () => {
    const { container } = renderApp(<BattleScreen />);
    expect(container.querySelector('.bt-winner')!.textContent).toMatch(/ beats /);
    expect(container.textContent).toMatch(/wins \d of 9/);
  });
});

describe('BattleScreen — the second side is wired the same as the first', () => {
  it('drives shields, energy, charges, fast move and IVs on side B', async () => {
    const { container } = renderApp(<BattleScreen />);
    const b = sides(container)[1];

    // Shields
    const twoShields = within(b).getByRole('button', { name: '2 shields' });
    fireEvent.click(twoShields);
    expect(twoShields.className).toMatch(/is-active/);

    // Starting energy
    const range = b.querySelector('input[type="range"]') as HTMLInputElement;
    fireEvent.change(range, { target: { value: '30' } });
    expect(b.querySelector('.bt-energy-read')!.textContent).toBe('30/100');

    // Charged moves come from the shared panel now, not from chips.
    const chargeCol = b.querySelectorAll('.moves-col')[1];
    const equipped = [...chargeCol.querySelectorAll('.move-tile')]
      .filter((t) => t.className.includes('is-active'));
    expect(equipped.length).toBeGreaterThan(0);

    // An IV step
    const before = b.textContent;
    const steppers = b.querySelectorAll('.iv-adjuster button');
    expect(steppers.length).toBeGreaterThan(0);
    // The first enabled one: a 0 Attack IV disables "Decrease Attack".
    fireEvent.click([...steppers].find((s) => !(s as HTMLButtonElement).disabled)!);
    expect(b.textContent).not.toBe(before);
  });

  it('changes side B\'s Pokémon without disturbing side A', async () => {
    const { container } = renderApp(<BattleScreen />);
    const [a, b] = sides(container);
    const aName = a.querySelector('.battle-mon-name')!.textContent;
    const input = b.querySelector('.species-search input') as HTMLInputElement;
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'medicham' } });
    const row = await waitFor(() => {
      const r = [...b.querySelectorAll('.search-row')].find((x) => /medicham/i.test(x.textContent ?? ''));
      if (!r) throw new Error('no Medicham');
      return r;
    });
    fireEvent.mouseDown(row);
    await waitFor(() => expect(b.textContent).toMatch(/Medicham/i));
    expect(a.querySelector('.battle-mon-name')!.textContent).toBe(aName);
  });

  it('toggles Best Buddy on either side, where a spread can exceed level 50', async () => {
    const { container } = renderApp(<BattleScreen />);
    // Pinned: the screen opens on a random pair now, and whether the toggle is
    // even enabled depends on the species drawn.
    for (const side of sides(container)) {
      await setSpecies(side, 'bulbasaur');
      const buddy = side.querySelector('.form-opt-buddy') as HTMLButtonElement;
      expect(buddy.disabled).toBe(false);
      fireEvent.click(buddy);
      expect(buddy.getAttribute('aria-pressed')).toBe('true');
    }
  });

  it('picks a fast move on side B through its browser', () => {
    const { container } = renderApp(<BattleScreen />);
    const b = sides(container)[1];
    const browse = b.querySelector('.move-picker-btn') as HTMLButtonElement;
    if (!browse) return;
    fireEvent.click(browse);
    const rows = [...b.querySelectorAll('.move-picker-row')];
    const other = rows.find((r) => !r.className.includes('is-active'));
    if (other) {
      const name = other.querySelector('.move-picker-name')!.textContent;
      fireEvent.click(other);
      expect(b.textContent).toContain(name);
    }
  });
});

describe('BattleScreen — the remaining controls', () => {
  it('the equipped fast-move chip is a label, not a control', () => {
    const { container } = renderApp(<BattleScreen />);
    const a = sides(container)[0];
    const chips = a.querySelector('.bt-chips');
    if (!chips) return; // one fast move: no chip row, no picker
    const equipped = chips.querySelector('.chip-btn') as HTMLButtonElement;
    const before = a.textContent;
    fireEvent.click(equipped);
    // It shows which move is equipped; clicking it changes nothing.
    expect(a.textContent).toBe(before);
  });

  it('offers Best Buddy on a species whose spread can still gain levels', async () => {
    const { container } = renderApp(<BattleScreen />);
    const b = sides(container)[1];
    const input = b.querySelector('.species-search input') as HTMLInputElement;
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'bulbasaur' } });
    const row = await waitFor(() => {
      const r = [...b.querySelectorAll('.search-row')].find((x) => /bulbasaur/i.test(x.textContent ?? ''));
      if (!r) throw new Error('no Bulbasaur');
      return r;
    });
    fireEvent.mouseDown(row);
    await waitFor(() => expect(b.textContent).toMatch(/Bulbasaur/i));

    const buddy = b.querySelector('.form-opt-buddy') as HTMLButtonElement;
    expect(buddy.disabled).toBe(false);
    fireEvent.click(buddy);
    expect(buddy.getAttribute('aria-pressed')).toBe('true');
    // Levels 50.5 and 51 are now in play, so the roll it reports must move.
    const back = b.querySelector('.form-opt-normal') as HTMLButtonElement;
    fireEvent.click(back);
    expect(back.getAttribute('aria-pressed')).toBe('true');
  });
});

describe('BattleScreen — the phone versus strip', () => {
  // The strip and the one-side-at-a-time switch exist for phones (CSS hides
  // them on desktop; jsdom applies no stylesheet), so this covers wiring.
  it('shows both Pokémon and tags the same winner as the outcome panel', async () => {
    const { container } = renderApp(<BattleScreen />);
    const [a, b] = sides(container);
    await setSpecies(a, 'Azumarill');
    await setSpecies(b, 'Registeel');
    const mons = [...container.querySelectorAll('.bt-vs-mon')];
    expect(mons.map((m) => m.querySelector('.bt-vs-name')!.textContent)).toEqual(['Azumarill', 'Registeel']);
    const winner = container.querySelector('.bt-winner')!.textContent!.split(' beats ')[0];
    expect(container.querySelector('.bt-vs-mon.is-winner .bt-vs-name')!.textContent).toBe(winner);
    expect(container.querySelectorAll('.bt-vs-mon.is-winner')).toHaveLength(1);
  });

  it('edits one side at a time, from the switch or by tapping a Pokémon in the strip', () => {
    const { container } = renderApp(<BattleScreen />);
    const pair = container.querySelector('.bt-pair')!;
    expect(pair.className).toMatch(/is-editing-a/);
    fireEvent.click(container.querySelectorAll('.bt-vs-mon')[1]);
    expect(pair.className).toMatch(/is-editing-b/);
    expect([...container.querySelectorAll('.bt-edit-switch button')].map((x) => x.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    fireEvent.click(container.querySelectorAll('.bt-edit-switch button')[0]);
    expect(pair.className).toMatch(/is-editing-a/);
    expect(container.querySelectorAll('.bt-vs-mon')[0].getAttribute('aria-pressed')).toBe('true');
  });
});

describe('BattleScreen — the console and its timeline', () => {
  const hpText = (c: HTMLElement) => [...c.querySelectorAll('.bt-hp b')].map((b) => b.textContent);

  it('shows the end of the fight, and both sides untouched at turn 0', () => {
    const { container } = renderApp(<BattleScreen />);
    const tl = container.querySelector('.tl') as HTMLElement;
    const end = hpText(container);
    expect(end.some((t) => t!.startsWith('0 /'))).toBe(true);
    fireEvent.keyDown(tl, { key: 'Home' });
    expect(tl.getAttribute('aria-valuenow')).toBe('0');
    // Full HP and starting energy before anything is thrown.
    expect(hpText(container).every((t) => { const [a, b] = t!.split(' / '); return a === b; })).toBe(true);
    expect([...container.querySelectorAll('.bt-status-energy')].map((e) => e.textContent)).toEqual(['0energy', '0energy']);
    fireEvent.keyDown(tl, { key: 'End' });
    expect(hpText(container)).toEqual(end);
  });

  it('holds turn 0 before a 1-turn fast move lands, and shows its hit one step later', async () => {
    // A 1-turn fast move registers on the engine's turn 0, so a timeline that
    // read "turn 0" as "everything logged at turn 0" opened on a hit already
    // taken. Step 0 is before anything is thrown; the hit lands at step 1.
    const { container } = renderApp(<BattleScreen />);
    const [a, b] = sides(container);
    await setSpecies(a, 'Toxapex');
    await setSpecies(b, 'Araquanid');
    const fastCol = a.querySelectorAll('.moves-col')[0];
    fireEvent.click(fastCol.querySelector('.move-picker-btn')!);
    const bite = [...fastCol.querySelectorAll('.move-picker-row')]
      .find((r) => r.querySelector('.move-picker-name')!.textContent === 'Bite')!;
    fireEvent.click(bite);
    await waitFor(() => expect(fastCol.textContent).toMatch(/Bite/));

    const tl = container.querySelector('.tl') as HTMLElement;
    fireEvent.keyDown(tl, { key: 'Home' });
    expect(tl.getAttribute('aria-valuenow')).toBe('0');
    expect(container.querySelector('.bt-clock')!.textContent).toMatch(/^0\.0s/);
    const full = hpText(container);
    expect(full.every((t) => { const [x, y] = t!.split(' / '); return x === y; })).toBe(true);
    expect([...container.querySelectorAll('.bt-status-energy')].map((e) => e.textContent)).toEqual(['0energy', '0energy']);

    // One step on: Bite has landed after its single 500ms turn.
    fireEvent.keyDown(tl, { key: 'ArrowRight' });
    expect(container.querySelector('.bt-clock')!.textContent).toMatch(/^0\.5s/);
    const [hpA, hpB] = hpText(container);
    expect(hpA).toBe(full[0]);
    const [nowB, maxB] = hpB!.split(' / ').map(Number);
    expect(nowB).toBeLessThan(maxB);
  });

  it('starts a side below full HP from Options, and names the setting on the closed fold', () => {
    const { container } = renderApp(<BattleScreen />);
    const a = sides(container)[0];
    const hp = a.querySelector('.bt-hp-range') as HTMLInputElement;
    fireEvent.change(hp, { target: { value: '40' } });
    expect(a.querySelector('.bt-opts-set')!.textContent).toContain('40 HP');
    fireEvent.keyDown(container.querySelector('.tl')!, { key: 'Home' });
    expect(hpText(container)[0]).toMatch(/^40 \//);
  });

  it('sets baiting and stat stages per side', () => {
    const { container } = renderApp(<BattleScreen />);
    const b = sides(container)[1];
    fireEvent.click(within(b).getByRole('button', { name: 'Off' }));
    fireEvent.click(within(b).getByRole('button', { name: 'Raise Atk' }));
    expect(b.querySelector('.bt-opts-set')!.textContent).toBe('bait off · +1/0');
  });
});

describe('BattleScreen — a double knockout', () => {
  // The rank-1 Shadow Sableye mirror (0/15/15) faints on the same turn at
  // every equal shield count and at 0v1 — PvPoke's own grid, cell for cell. PvPoke scores that a draw; the engine's `win`
  // alone would hand it to Pokémon 1. It opens on PvPoke's Shadow set — Foul
  // Play + Drain Punch, not plain Sableye's Power Gem — and Drain Punch's
  // Defense boost is why the 1v1 ends on a Shadow Claw rather than a Foul Play.
  it('reports a tie, not a winner, and counts it apart from the wins', async () => {
    const { container } = renderApp(<BattleScreen />);
    for (const side of sides(container)) {
      await setSpecies(side, 'Sableye');
      fireEvent.click(side.querySelector('.form-opt-shadow')!);
    }
    expect(container.querySelector('.bt-winner')!.textContent).toBe('Simultaneous knockout');
    expect(container.querySelector('.bt-margin')!.textContent).toMatch(/Both faint on the same turn at 1v1 shields · CMP tie/);
    const cells = [...container.querySelectorAll('.bt-matrix tbody td')];
    expect(cells.filter((c) => c.classList.contains('is-tie')).map((c) => cells.indexOf(c))).toEqual([0, 1, 4, 8]);
    expect(container.querySelector('.bt-matrix-note')!.textContent).toMatch(/wins 3 of 9 · 4 double KO/);
    expect(container.querySelectorAll('.bt-vs-mon.is-winner')).toHaveLength(0);
    for (const side of sides(container)) {
      expect([...side.querySelectorAll('.moves-col')[1].querySelectorAll('.move-name')].map((n) => n.textContent)).toEqual(['Foul Play', 'Drain Punch']);
    }
    for (const lane of container.querySelectorAll('.tl-lane')) {
      expect([...lane.querySelectorAll('.tl-ev')].at(-1)!.className).toMatch(/is-fast/);
    }
  });
});
