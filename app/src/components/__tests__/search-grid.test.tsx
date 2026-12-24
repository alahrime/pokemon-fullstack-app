import { describe, it, expect } from 'vitest';
import { fireEvent } from '@testing-library/react';
import { renderApp } from '../../test/render';
import { SpeciesSearch } from '../SpeciesSearch';

/**
 * The results board: a grid whose column count comes from the panel's width.
 * jsdom applies no stylesheet, so the geometry is measured in the browser; what
 * holds here is the keyboard model and the windowing, which are JavaScript.
 * With jsdom's 1024px window the panel is 1000px wide, which fits 8 columns.
 */
const open = () => {
  const { container } = renderApp(<SpeciesSearch id="g" value="" startEmpty onChange={() => {}} />);
  const input = container.querySelector('input') as HTMLInputElement;
  fireEvent.focus(input);
  const cols = Number((container.querySelector('.search-grid') as HTMLElement).style.getPropertyValue('--cols'));
  // Ids in board order as first rendered. The window re-slices as the cursor
  // scrolls, so an index into the rendered tiles would drift; the
  // active-descendant id does not.
  const ids = [...container.querySelectorAll('.search-tile')].map((t) => t.id);
  const active = () => ids.indexOf(input.getAttribute('aria-activedescendant') ?? '');
  return { container, input, cols, active };
};

describe('SpeciesSearch results grid', () => {
  it('lays a random draw out as a board of several rows of 8–10', () => {
    const { container, cols } = open();
    expect(cols).toBeGreaterThanOrEqual(8);
    expect(cols).toBeLessThanOrEqual(10);
    // At least the 3–4 rows the default box shows are mounted, whole rows only.
    const n = container.querySelectorAll('.search-tile').length;
    expect(n).toBeGreaterThanOrEqual(cols * 3);
    expect(n % cols).toBe(0);
  });

  it('steps a whole row on Up and Down', () => {
    const { input, cols, active } = open();
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(active()).toBe(cols);
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(active()).toBe(cols * 2);
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(active()).toBe(cols);
  });

  it('leaves Left and Right to the caret until the board is entered', () => {
    const { input, cols, active } = open();
    fireEvent.change(input, { target: { value: 'a' } });
    // Typing: the arrows edit the text, so the highlight must not move and the
    // key must not be swallowed.
    expect(fireEvent.keyDown(input, { key: 'ArrowRight' })).toBe(true);
    expect(active()).toBe(0);
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(fireEvent.keyDown(input, { key: 'ArrowRight' })).toBe(false);
    expect(active()).toBe(cols + 1);
    fireEvent.keyDown(input, { key: 'ArrowLeft' });
    fireEvent.keyDown(input, { key: 'ArrowLeft' });
    expect(active()).toBe(cols - 1);
    // Typing again hands the arrows back to the text.
    fireEvent.change(input, { target: { value: 'ab' } });
    expect(fireEvent.keyDown(input, { key: 'ArrowRight' })).toBe(true);
  });

  it('names each tile by the Pokémon first, not by its dex label', () => {
    const { container } = open();
    const t = container.querySelector('.search-tile')!;
    const name = t.querySelector('.search-row-name')!.textContent!;
    expect(t.getAttribute('aria-label')!.startsWith(name)).toBe(true);
  });

  it('places the cursor on the active tile column and row', () => {
    const { container, input, cols } = open();
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowRight' });
    const cur = container.querySelector('.search-cursor') as HTMLElement;
    expect(cur.style.transform).toContain('calc(1 * (100% + 8px))');
    expect(cols).toBeGreaterThan(1);
  });
});
