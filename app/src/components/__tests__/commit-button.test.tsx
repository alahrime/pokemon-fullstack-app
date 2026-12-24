import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { useState } from 'react';
import { buttonClasses, BTN_FX, DOCK_MARK } from '../../lib/buttonClasses';
import { CommitButton, DockButton } from '../CommitButton';
import { AddPokemonModal } from '../AddPokemonModal';
import { renderApp } from '../../test/render';

/**
 * The commit family: the helper's class composition, the armed pulse's state
 * transitions, and the add modal's foot built from it. jsdom paints nothing,
 * so what is held here is structure and state; the geometry (equal heights,
 * baselines, the inset focus ring) was measured in the browser.
 */

const classes = (s: string) => s.split(/\s+/).filter(Boolean);

/** jsdom has no AnimationEvent, so React listens for the prefixed name there; send both. */
const animationEnd = (el: Element) => act(() => {
  for (const type of ['animationend', 'webkitAnimationEnd']) el.dispatchEvent(new Event(type, { bubbles: true }));
});

describe('buttonClasses', () => {
  it('builds on the existing .btn system rather than forking it', () => {
    expect(classes(buttonClasses())).toEqual(expect.arrayContaining(['btn', 'btn-primary', 'btn-commit', 'chamfer', 'group/btn']));
    expect(classes(buttonClasses({ intent: 'secondary' }))).toEqual(expect.arrayContaining(['btn', 'btn-secondary', 'btn-commit-alt']));
    expect(classes(buttonClasses({ intent: 'dock' }))).toEqual(expect.arrayContaining(['btn', 'btn-dock']));
    // Only the commit intent is filled.
    expect(classes(buttonClasses({ intent: 'secondary' }))).not.toContain('btn-primary');
  });

  it('gives commit and its partner the same box at the same size, so they share a height and baseline', () => {
    const box = (s: string) => classes(s).filter((c) => /^(min-h|px|py|text-(xs|sm|base))/.test(c));
    expect(box(buttonClasses({ intent: 'commit', size: 'sm' }))).toEqual(box(buttonClasses({ intent: 'secondary', size: 'sm' })));
  });

  it('draws the focus ring inside the chamfer, where clip-path cannot cut it off', () => {
    for (const intent of ['commit', 'secondary', 'dock'] as const) {
      const c = classes(buttonClasses({ intent }));
      expect(c, intent).toContain('focus-visible:-outline-offset-4');
      expect(c.some((x) => x.startsWith('focus-visible:outline-('))).toBe(true);
    }
  });

  it('pulses only from the armed attribute, and once', () => {
    const c = classes(buttonClasses());
    const armed = c.find((x) => x.startsWith('data-armed:animate-'));
    expect(armed).toMatch(/_1\]$/);
    expect(BTN_FX).toMatch(/group-data-armed\/btn:animate-\[commit-lock_[^\]]*_1\]/);
  });

  it('chamfers by default and can opt out, and passes extra classes through', () => {
    expect(classes(buttonClasses({ chamfer: false }))).not.toContain('chamfer');
    expect(classes(buttonClasses({ block: true, className: 'x-extra' }))).toEqual(expect.arrayContaining(['w-full', 'x-extra']));
    // `bay` is sized by the slot's own rule; no box utilities to outrank it.
    expect(classes(buttonClasses({ intent: 'dock', size: 'bay' })).filter((x) => /^(min-h|p[xy]?)-/.test(x))).toEqual([]);
  });

  it('keeps every class a whole literal in the source, so Tailwind generates it', () => {
    // A class glued to `${` is invisible to Tailwind's scanner.
    const src = readFileSync('src/lib/buttonClasses.ts', 'utf8');
    expect(src).not.toMatch(/\S\$\{/);
  });

  it('defines the paint the utilities switch, and the chamfer utility they rely on', () => {
    const css = readFileSync('src/styles/components.css', 'utf8');
    for (const sel of ['.btn-commit', '.btn-commit-alt', '.btn-fx', '.btn-dock', '.dock-mark']) {
      expect(css.match(new RegExp(`^\\${sel}\\s*\\{`, 'gm')) ?? [], sel).toHaveLength(1);
    }
    expect(css).toMatch(/@keyframes commit-arm/);
    expect(css).toMatch(/@keyframes commit-lock/);
    expect(readFileSync('src/index.css', 'utf8')).toMatch(/@utility chamfer\s*\{[^}]*var\(--chamfer, 9px\)/);
    expect(DOCK_MARK).toMatch(/group-hover\/btn:rotate-90/);
  });
});

function Harness({ start = false }: { start?: boolean }) {
  const [ready, setReady] = useState(start);
  return (
    <>
      <button type="button" onClick={() => setReady((r) => !r)}>toggle</button>
      <CommitButton disabled={!ready}>Add to team</CommitButton>
    </>
  );
}

describe('the armed pulse', () => {
  const commit = () => screen.getByRole('button', { name: 'Add to team' });
  const toggle = () => fireEvent.click(screen.getByRole('button', { name: 'toggle' }));

  it('is not armed on mount, enabled or not', () => {
    render(<Harness start />);
    expect(commit().hasAttribute('data-armed')).toBe(false);
  });

  it('arms when it goes from disabled to enabled, and rests after its own animation', () => {
    render(<Harness />);
    expect(commit().hasAttribute('data-armed')).toBe(false);
    toggle();
    expect((commit() as HTMLButtonElement).disabled).toBe(false);
    expect(commit().hasAttribute('data-armed')).toBe(true);

    // The chrome's own animation ending bubbles up; it must not end the pulse.
    const fx = commit().querySelector('.btn-fx')!;
    animationEnd(fx);
    expect(commit().hasAttribute('data-armed')).toBe(true);

    animationEnd(commit());
    expect(commit().hasAttribute('data-armed')).toBe(false);
  });

  it('disarms when disabled mid-pulse, and arms again on the next enable', () => {
    render(<Harness />);
    toggle();
    expect(commit().hasAttribute('data-armed')).toBe(true);
    toggle();
    expect(commit().hasAttribute('data-armed')).toBe(false);
    toggle();
    expect(commit().hasAttribute('data-armed')).toBe(true);
  });

  it('still calls a caller\'s own onAnimationEnd', () => {
    const spy = vi.fn();
    render(<CommitButton onAnimationEnd={spy}>Go</CommitButton>);
    animationEnd(screen.getByRole('button', { name: 'Go' }));
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('never arms the secondary intent', () => {
    function Alt() {
      const [on, setOn] = useState(false);
      return <CommitButton intent="secondary" disabled={!on} onClick={() => {}} onMouseEnter={() => setOn(true)}>Cancel</CommitButton>;
    }
    render(<Alt />);
    fireEvent.mouseEnter(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Cancel' }).hasAttribute('data-armed')).toBe(false);
  });
});

describe('DockButton', () => {
  it('is named by its label alone, the plus hidden', () => {
    render(<DockButton label="Add Pokémon" />);
    expect(screen.getByRole('button', { name: 'Add Pokémon' }).querySelector('.dock-mark')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('keeps a name that has always included the plus', () => {
    render(<DockButton label="Add Pokémon" announceMark />);
    expect(screen.getByRole('button', { name: '+ Add Pokémon' })).toBeTruthy();
  });
});

describe('the add modal foot', () => {
  const pick = () => {
    const input = document.querySelector('.modal-search input') as HTMLInputElement;
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'azumarill' } });
    fireEvent.keyDown(input, { key: 'Enter' });
  };

  it('says why the commit is disabled, and arms it once a Pokémon is picked', () => {
    renderApp(<AddPokemonModal league="great" onCommit={() => {}} onClose={() => {}} />);
    const add = screen.getByRole('button', { name: 'Add to team' }) as HTMLButtonElement;
    expect(add.disabled).toBe(true);
    expect(add.hasAttribute('data-armed')).toBe(false);
    expect(screen.getByRole('button', { name: 'Add to team' })).toHaveAccessibleDescription('Pick a Pokémon first');

    pick();
    const armed = screen.getByRole('button', { name: 'Add to team' }) as HTMLButtonElement;
    expect(armed.disabled).toBe(false);
    expect(armed.hasAttribute('data-armed')).toBe(true);
    expect(armed.hasAttribute('aria-describedby')).toBe(false);
    expect(document.getElementById('modal-commit-why')).toBeNull();
  });

  it('commits the Pokémon that was typed, not whatever the board drew first', () => {
    // `pick` presses Enter inside the search debounce. That used to commit
    // the first tile of the random draw — this suite passed on "Garchomp
    // (Shadow)" while asking for Azumarill — so assert the ref itself.
    const onCommit = vi.fn();
    renderApp(<AddPokemonModal league="great" onCommit={onCommit} onClose={() => {}} />);
    pick();
    fireEvent.click(screen.getByRole('button', { name: 'Add to team' }));
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit.mock.calls[0][0].ref).toBe('azumarill');
  });

  it('opens an edit armed-free: it was never disabled', () => {
    renderApp(<AddPokemonModal league="great" initial={{ ref: 'azumarill', chargeIds: [], fastIdx: 0, iv: { a: 0, d: 15, s: 15 } }} onCommit={() => {}} onClose={() => {}} />);
    expect(screen.getByRole('button', { name: 'Save changes' }).hasAttribute('data-armed')).toBe(false);
    expect(screen.getByRole('button', { name: 'Cancel' }).className).toContain('btn-commit-alt');
  });
});
