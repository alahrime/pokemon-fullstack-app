import { describe, it, expect, beforeEach } from 'vitest';
import { fireEvent } from '@testing-library/react';
import { renderApp } from '../../test/render';
import App from '../../App';

beforeEach(() => localStorage.clear());

describe('the command bar', () => {
  it('holds tools only: the destinations are in the one list beside it', () => {
    const { container } = renderApp(<App />);
    expect(container.querySelector('.nav [data-screen]')).toBeNull();
    // Straight from the landing page to any screen, in one click.
    fireEvent.click(container.querySelector('.nav-tab[data-screen="cpiv"]')!);
    expect(container.querySelector('.nav-tab.is-active')!.textContent).toMatch(/CP → IV/);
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
