import { describe, it, expect, vi } from 'vitest';
import { fireEvent, waitFor } from '@testing-library/react';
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

  it('commits what was typed when Enter beats the debounce', () => {
    const onChange = vi.fn();
    const { container } = renderApp(<SpeciesSearch id="fast" value="" startEmpty onChange={onChange} />);
    const input = container.querySelector('input') as HTMLInputElement;
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'azumarill' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith('azumarill');
  });

  it('never leaves the highlight past the end of a shrunken list', async () => {
    const { container, input } = open();
    // Arrow through the 250-tile draw, then narrow to a single match.
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.change(input, { target: { value: 'azumarill' } });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    await waitFor(() => expect(container.querySelectorAll('.search-tile')).toHaveLength(1));
    const only = container.querySelector('.search-tile')!;
    expect(only.getAttribute('aria-selected')).toBe('true');
    expect(input.getAttribute('aria-activedescendant')).toBe(only.id);
  });

  it('opens at the top again after being scrolled and closed', () => {
    const { container, input } = open();
    const scroller = container.querySelector('.search-scroll') as HTMLElement;
    fireEvent.scroll(scroller, { target: { scrollTop: 1800 } });
    fireEvent.blur(input);
    fireEvent.focus(input);
    // The window must start at row 0: no leading padding standing in for rows
    // that the (reset) scroll box is not showing.
    const list = container.querySelector('.search-grid') as HTMLElement;
    expect(parseFloat(list.style.paddingTop)).toBe(10);
  });

  it('only names an active option that is in the DOM', () => {
    const { container, input } = open();
    const scroller = container.querySelector('.search-scroll') as HTMLElement;
    fireEvent.scroll(scroller, { target: { scrollTop: 3000 } });
    const ad = input.getAttribute('aria-activedescendant');
    if (ad) expect(document.getElementById(ad)).not.toBeNull();
  });
});

describe('dealing the board', () => {
  it('mounts one row at first, then the visible rows, then the overscan once they have arrived', async () => {
    // jsdom's 0-high list reads as scrolled past its first tile, which mounts everything at once.
    const height = vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(600);
    try {
      const { container, cols } = open();
      const rows = () => container.querySelectorAll('.search-tile').length / cols;
      const entering = () => !!container.querySelector('.search-grid.is-entering');
      expect(rows()).toBe(1);
      await waitFor(() => expect(rows()).toBe(4));
      expect(entering()).toBe(true);
      await waitFor(() => expect(entering()).toBe(false), { timeout: 5000 });
      expect(rows()).toBeGreaterThan(4);
    } finally {
      height.mockRestore();
    }
  });
});
