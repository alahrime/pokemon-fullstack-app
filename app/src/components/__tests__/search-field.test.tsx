import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { useState } from 'react';
import { readFileSync } from 'node:fs';
import { SearchField, SearchSubmit } from '../SearchField';

afterEach(cleanup);

/** A controlled field, the way every caller uses it. */
function Harness(props: Partial<Parameters<typeof SearchField>[0]> & { initial?: string }) {
  const { initial = '', ...rest } = props;
  const [v, setV] = useState(initial);
  return <SearchField aria-label="Find" placeholder="Type…" value={v} onValueChange={setV} {...rest} />;
}
const box = () => screen.getByLabelText('Find') as HTMLInputElement;

describe('SearchField', () => {
  it('passes input props through: id, type, placeholder, aria-label, handlers', () => {
    const onChange = vi.fn();
    const onKeyDown = vi.fn();
    const onFocus = vi.fn();
    render(<Harness id="f1" type="search" onChange={onChange} onKeyDown={onKeyDown} onFocus={onFocus} autoComplete="off" />);
    const input = box();
    expect(input.id).toBe('f1');
    expect(input.type).toBe('search');
    expect(input.placeholder).toBe('Type…');
    expect(input.getAttribute('autocomplete')).toBe('off');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'ab' } });
    fireEvent.keyDown(input, { key: 'a' });
    expect(onFocus).toHaveBeenCalledOnce();
    expect(onChange).toHaveBeenCalledOnce();
    expect(onKeyDown).toHaveBeenCalledOnce();
    expect(input.value).toBe('ab');
  });

  it('shows a clear button only while there is text, and it empties and refocuses', () => {
    render(<Harness />);
    expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull();
    fireEvent.change(box(), { target: { value: 'dra' } });
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(box().value).toBe('');
    expect(document.activeElement).toBe(box());
    expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull();
  });

  it('names the clear button as asked, and can leave it out', () => {
    const { unmount } = render(<Harness initial="x" clearLabel="Clear" />);
    expect(screen.getByRole('button', { name: 'Clear' })).toBeTruthy();
    unmount();
    render(<Harness initial="x" clearable={false} />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('Escape clears text without letting the key through; an empty field lets it through', () => {
    const outer = vi.fn();
    render(
      <div onKeyDown={outer}>
        <Harness initial="water" />
      </div>,
    );
    fireEvent.keyDown(box(), { key: 'Escape' });
    expect(box().value).toBe('');
    expect(outer).not.toHaveBeenCalled();
    fireEvent.keyDown(box(), { key: 'Escape' });
    expect(outer).toHaveBeenCalledOnce();
  });

  it("a caller's own Escape handling wins when it prevents the default", () => {
    render(<Harness initial="water" onKeyDown={(e) => e.key === 'Escape' && e.preventDefault()} />);
    fireEvent.keyDown(box(), { key: 'Escape' });
    expect(box().value).toBe('water');
  });

  it('keeps its decoration out of the accessibility tree and announces the count', () => {
    const { container } = render(<Harness count="3 tables" />);
    for (const el of container.querySelectorAll('.search-fx, .nav-search-glyph')) expect(el.getAttribute('aria-hidden')).toBe('true');
    const count = screen.getByText('3 tables');
    expect(count.getAttribute('aria-live')).toBe('polite');
  });

  it('a flush SearchSubmit submits, reports busy, and is disabled as told', () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
    const { rerender } = render(
      <form onSubmit={onSubmit}>
        <SearchField aria-label="Find" value="a" onValueChange={() => {}} action={<SearchSubmit>Search</SearchSubmit>} />
      </form>,
    );
    const btn = screen.getByRole('button', { name: 'Search' });
    expect(btn.getAttribute('type')).toBe('submit');
    expect(btn.hasAttribute('data-busy')).toBe(false);
    fireEvent.click(btn);
    expect(onSubmit).toHaveBeenCalledOnce();
    rerender(
      <form onSubmit={onSubmit}>
        <SearchField aria-label="Find" value="a" onValueChange={() => {}} action={<SearchSubmit busy disabled>Searching…</SearchSubmit>} />
      </form>,
    );
    const busy = screen.getByRole('button', { name: 'Searching…' }) as HTMLButtonElement;
    // Styled from data-busy, announced through a status region; aria-busy on
    // the button would tell a screen reader to hold off reading it.
    expect(busy.hasAttribute('data-busy')).toBe(true);
    expect(busy.hasAttribute('aria-busy')).toBe(false);
    expect(screen.getByRole('status').textContent).toBe('Searching…');
    expect(busy.disabled).toBe(true);
  });

  it('reuses the species field\u2019s lock-on rather than restating it', () => {
    // The scan keyframes exist once, in the species search block; the busy
    // sweep it references must exist too, or the animation silently no-ops.
    const css = readFileSync('src/styles/components.css', 'utf8');
    expect(css.match(/@keyframes search-scan\b/g)).toHaveLength(1);
    expect(css.match(/@keyframes search-busy\b/g)).toHaveLength(1);
    expect(readFileSync('src/index.css', 'utf8')).toMatch(/@utility chamfer \{/);
  });
});
