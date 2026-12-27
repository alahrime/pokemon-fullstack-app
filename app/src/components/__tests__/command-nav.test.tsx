import { describe, it, expect, beforeEach } from 'vitest';
import { fireEvent } from '@testing-library/react';
import { renderApp } from '../../test/render';
import App from '../../App';
import { SECTIONS, railScreens } from '../../lib/screens';

beforeEach(() => localStorage.clear());

describe('the command bar', () => {
  it('opens the whole map from any section, every screen one click away', () => {
    const { container } = renderApp(<App />);
    const play = container.querySelector('.nav-section[data-section="play"]')!;
    fireEvent.keyDown(play, { key: 'ArrowDown' });
    const mega = container.querySelector('.nav-mega')!;
    expect(mega).toBeTruthy();
    const expected = SECTIONS.flatMap((s) => railScreens(s).map((d) => d.id));
    expect([...mega.querySelectorAll('.nav-tile')].map((t) => t.getAttribute('data-screen'))).toEqual(expected);
    expect(mega.querySelector('.nav-mega-col.is-hot .nav-mega-title')!.textContent).toBe('Play');
    // Straight from the landing page to a screen in another section.
    fireEvent.click(mega.querySelector('.nav-tile[data-screen="moves"]')!);
    expect(container.querySelector('.nav-mega')).toBeNull();
    expect(container.querySelector('.nav-tab.is-active')!.textContent).toMatch(/Moves/);
  });

  it('opens a filterable launcher with Ctrl K, and Enter goes to the first match', () => {
    const { container } = renderApp(<App />);
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const input = document.body.querySelector('.launcher-input') as HTMLInputElement;
    expect(input).toBeTruthy();
    fireEvent.change(input, { target: { value: 'tracker' } });
    const opts = document.body.querySelectorAll('.launcher [role="option"]');
    expect(opts).toHaveLength(1);
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(document.body.querySelector('.launcher')).toBeNull();
    expect(container.querySelector('.nav-tab.is-active')!.textContent).toMatch(/Battle Tracker/);
  });

  it('Escape closes the launcher without navigating', () => {
    const { container } = renderApp(<App />);
    fireEvent.click(container.querySelector('.cmd-launch')!);
    fireEvent.keyDown(document.body.querySelector('.launcher-input')!, { key: 'Escape' });
    expect(document.body.querySelector('.launcher')).toBeNull();
    expect(container.querySelector('.landing-board-wrap')).toBeTruthy();
  });
});
