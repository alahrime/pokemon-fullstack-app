import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent } from '@testing-library/react';
import { renderApp } from '../../test/render';
import { MovePicker, gridColumns } from '../MovePicker';
import { SPECIES_BY_ID } from '../../lib/data';
import type { ChargeMove, FastMove } from '../../lib/types';

beforeEach(() => localStorage.clear());

const charges = SPECIES_BY_ID.get('azumarill')!.chargeMoves;
const fasts = SPECIES_BY_ID.get('azumarill')!.fastMoves;

/** Open a picker and return its field, board and the cursor tile reader. */
function openPicker(onPick = vi.fn(), isActive = (_m: unknown) => false, moves: (FastMove | ChargeMove)[] = charges, cols?: number) {
  const r = renderApp(<MovePicker count={moves.length} moves={moves} isActive={isActive} onPick={onPick} />);
  fireEvent.click(r.container.querySelector('.move-picker-btn')!);
  const input = r.container.querySelector('input')!;
  const grid = r.container.querySelector<HTMLElement>('[role="listbox"]')!;
  // jsdom applies no stylesheet, so the container queries never resolve; pin
  // a resolved track list the way a browser reports one.
  if (cols) grid.style.gridTemplateColumns = Array(cols).fill('160px').join(' ');
  const cursor = () => {
    const tiles = [...r.container.querySelectorAll('[role="option"]')];
    return tiles.findIndex((t) => t.getAttribute('data-cursor') === 'true');
  };
  const key = (k: string) => fireEvent.keyDown(input, { key: k });
  return { ...r, input, grid, cursor, key, onPick };
}

describe('gridColumns', () => {
  it('counts resolved tracks, and treats an unresolved grid as one column', () => {
    const el = document.createElement('div');
    document.body.append(el);
    expect(gridColumns(el)).toBe(1);
    el.style.gridTemplateColumns = '170px 170px 170px';
    expect(gridColumns(el)).toBe(3);
    el.style.gridTemplateColumns = 'repeat(3, 1fr)';
    expect(gridColumns(el)).toBe(1);
    expect(gridColumns(null)).toBe(1);
    el.remove();
  });
});

describe('MovePicker board', () => {
  it('renders every move as an option with its power and energy', () => {
    const { container } = openPicker();
    const tiles = container.querySelectorAll('[role="option"]');
    expect(tiles).toHaveLength(charges.length);
    const first = tiles[0].textContent!;
    expect(first).toContain(charges[0].name);
    expect(first).toContain(String(charges[0].power));
    expect(first).toContain(String(charges[0].energy));
  });

  it('shows a fast move’s energy gain and turns', () => {
    const { container } = openPicker(vi.fn(), () => false, fasts);
    const t = container.querySelector('[role="option"]')!.textContent!;
    expect(t).toContain(`+${fasts[0].energyGain}`);
    expect(t).toContain(String(fasts[0].turns));
  });

  it('marks equipped moves as selected options', () => {
    const { container } = openPicker(vi.fn(), (m) => m === charges[1]);
    const tiles = container.querySelectorAll('[role="option"]');
    expect(tiles[1].getAttribute('aria-selected')).toBe('true');
    expect(tiles[0].getAttribute('aria-selected')).toBe('false');
  });

  it('Down enters the board on the first tile, then steps a whole row', () => {
    const p = openPicker(vi.fn(), () => false, charges, 2);
    expect(p.cursor()).toBe(-1);
    p.key('ArrowDown');
    expect(p.cursor()).toBe(0);
    expect(p.input.getAttribute('aria-activedescendant')).toBe(
      p.container.querySelectorAll('[role="option"]')[0].id,
    );
    p.key('ArrowDown');
    expect(p.cursor()).toBe(2);
  });

  it('Down from the last row lands on the final tile', () => {
    const p = openPicker(vi.fn(), () => false, charges, 100);
    p.key('ArrowDown');
    p.key('ArrowDown');
    expect(p.cursor()).toBe(charges.length - 1);
  });

  it('Left/Right edit the text until the board is entered, then step tiles', () => {
    const p = openPicker(vi.fn(), () => false, charges, 3);
    const right = fireEvent.keyDown(p.input, { key: 'ArrowRight' });
    // Not prevented: the caret moves, and no tile is engaged.
    expect(right).toBe(true);
    expect(p.cursor()).toBe(-1);
    p.key('ArrowDown');
    p.key('ArrowRight');
    expect(p.cursor()).toBe(1);
    p.key('ArrowLeft');
    p.key('ArrowLeft');
    expect(p.cursor()).toBe(0);
  });

  it('Up steps a row and leaves the board from the top row', () => {
    const p = openPicker(vi.fn(), () => false, charges, 2);
    p.key('ArrowDown');
    p.key('ArrowDown');
    expect(p.cursor()).toBe(2);
    p.key('ArrowUp');
    expect(p.cursor()).toBe(0);
    p.key('ArrowUp');
    expect(p.cursor()).toBe(-1);
    expect(p.input.getAttribute('aria-activedescendant')).toBeNull();
    // Back in the text, Left/Right are the caret's again.
    expect(fireEvent.keyDown(p.input, { key: 'ArrowLeft' })).toBe(true);
  });

  it('Enter picks the tile under the cursor, and stays open for more', () => {
    const p = openPicker(vi.fn(), () => false, charges, 2);
    p.key('ArrowDown');
    p.key('ArrowRight');
    p.key('Enter');
    expect(p.onPick).toHaveBeenCalledWith(charges[1]);
    expect(p.container.querySelector('[role="listbox"]')).not.toBeNull();
  });

  it('Enter picks the only match without entering the board', () => {
    // A move whose name no other move's name or type contains.
    const unique = charges.find((m) => {
      const n = m.name.toLowerCase();
      return charges.filter((o) => o.name.toLowerCase().includes(n) || o.type.toLowerCase().includes(n)).length === 1;
    })!;
    const p = openPicker();
    fireEvent.change(p.input, { target: { value: unique.name } });
    expect(p.container.querySelectorAll('[role="option"]')).toHaveLength(1);
    p.key('Enter');
    expect(p.onPick).toHaveBeenCalledWith(unique);
  });

  it('Enter with several matches and no cursor picks nothing', () => {
    const p = openPicker();
    p.key('Enter');
    expect(p.onPick).not.toHaveBeenCalled();
  });

  it('typing drops the cursor back to the text', () => {
    const p = openPicker(vi.fn(), () => false, charges, 2);
    p.key('ArrowDown');
    expect(p.cursor()).toBe(0);
    fireEvent.change(p.input, { target: { value: 'a' } });
    expect(p.cursor()).toBe(-1);
  });

  it('hover engages a tile without entering the board', () => {
    const p = openPicker(vi.fn(), () => false, charges, 3);
    const tiles = p.container.querySelectorAll('[role="option"]');
    fireEvent.mouseEnter(tiles[2]);
    expect(p.cursor()).toBe(2);
    expect(fireEvent.keyDown(p.input, { key: 'ArrowRight' })).toBe(true);
    expect(p.cursor()).toBe(2);
  });

  it('Down with no matches does nothing', () => {
    const p = openPicker();
    fireEvent.change(p.input, { target: { value: 'zzzz-no-move' } });
    expect(p.container.textContent).toContain('No move matches');
    expect(fireEvent.keyDown(p.input, { key: 'ArrowDown' })).toBe(true);
  });

  it('arms the entrance on open and goes idle afterwards', async () => {
    vi.useFakeTimers();
    try {
      const p = openPicker();
      expect(p.grid.getAttribute('data-state')).toBe('opening');
      await act(async () => { vi.advanceTimersByTime(1000); });
      expect(p.grid.getAttribute('data-state')).toBe('idle');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('MovePicker Escape', () => {
  it('closes and gives focus back to the trigger, not to the page', () => {
    const { container, input } = openPicker();
    input.focus();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(container.querySelector('[role="listbox"]')).toBeNull();
    expect(document.activeElement).toBe(container.querySelector('.move-picker-btn'));
  });
});
