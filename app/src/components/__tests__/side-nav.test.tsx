import { describe, it, expect, vi } from 'vitest';
import { fireEvent } from '@testing-library/react';
import { renderApp } from '../../test/render';
import { SideNav } from '../SideNav';
import { TabBar } from '../TabBar';
import { ScreenIcon } from '../ScreenIcon';
import { SECTIONS, TAB_SCREENS, railScreens } from '../../lib/screens';
import type { Badges } from '../../lib/badges';
import type { Screen } from '../../state/AppState';

const ALL = SECTIONS.flatMap((s) => railScreens(s).map((d) => d.id));
const ids = (root: ParentNode, sel: string) => [...root.querySelectorAll(sel)].map((t) => t.getAttribute('data-screen'));
const lit = (root: ParentNode, sel: string) => ids(root, `${sel}[aria-current="page"]`);
const side = (screen: Screen, badges: Badges = {}, onGo = vi.fn()) =>
  renderApp(<SideNav screen={screen} badges={badges} onGo={onGo} />).container;
const bar = (screen: Screen, badges: Badges = {}, onGo = vi.fn()) =>
  renderApp(<TabBar screen={screen} badges={badges} onGo={onGo} />).container;
const openMenu = (c: HTMLElement) => fireEvent.click(c.querySelector('.is-menu')!);

describe('SideNav', () => {
  it('lists every screen under its section, whichever one is open', () => {
    for (const screen of ['landing', 'cpiv', 'chat'] as const) {
      const c = side(screen);
      expect(ids(c, '.nav-tab')).toEqual(ALL);
      expect([...c.querySelectorAll('.side-nav-title')].map((t) => t.textContent)).toEqual(['Analyze', 'Teams', 'Play']);
    }
  });
  it('lights the current screen, and the parent of one opened from a row', () => {
    expect(lit(side('cpiv'), '.nav-tab')).toEqual(['cpiv']);
    expect(lit(side('match'), '.nav-tab')).toEqual(['matchmaking']);
    expect(lit(side('player'), '.nav-tab')).toEqual(['records']);
    expect(lit(side('landing'), '.nav-tab')).toEqual([]);
  });
  it('shows a badge only where something is waiting, with an accessible name', () => {
    const badges = side('report', { friends: 2 }).querySelectorAll('.nav-badge');
    expect(badges).toHaveLength(1);
    expect(badges[0].getAttribute('aria-label')).toBe('2 waiting');
  });
  it('reports the chosen screen', () => {
    const onGo = vi.fn();
    fireEvent.click(side('friends', {}, onGo).querySelector('[data-screen="cpiv"]')!);
    expect(onGo).toHaveBeenCalledWith('cpiv');
  });
});

describe('TabBar', () => {
  it('keeps CP → IV on the bar itself', () => {
    const c = bar('report');
    expect(ids(c, '.tabbar-item[data-screen]')).toEqual(TAB_SCREENS);
    expect(c.querySelector('.tabbar-item[data-screen="cpiv"]')!.textContent).toBe('CP → IV');
  });
  it('Menu opens every screen and Account; choosing one goes there and closes it', () => {
    const onGo = vi.fn();
    const c = bar('report', {}, onGo);
    expect(c.querySelector('.menu-sheet')).toBeNull();
    openMenu(c);
    expect(ids(c, '.menu-tile')).toEqual([...ALL, 'account']);
    fireEvent.click(c.querySelector('.menu-tile[data-screen="tracker"]')!);
    expect(onGo).toHaveBeenCalledWith('tracker');
    expect(c.querySelector('.menu-sheet')).toBeNull();
  });
  it('Escape closes the sheet and returns focus to Menu; the scrim and Menu close it too', () => {
    const c = bar('report');
    openMenu(c);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(c.querySelector('.menu-sheet')).toBeNull();
    expect(document.activeElement).toBe(c.querySelector('.is-menu'));
    openMenu(c);
    fireEvent.click(c.querySelector('.sheet-scrim')!);
    expect(c.querySelector('.menu-sheet')).toBeNull();
    openMenu(c);
    openMenu(c);
    expect(c.querySelector('.menu-sheet')).toBeNull();
  });
  it('lights Menu when the current screen is behind it, but not on the home page', () => {
    const menuLit = (s: Screen) => bar(s).querySelector('.is-menu')!.classList.contains('is-active');
    expect(menuLit('chat')).toBe(true);
    expect(menuLit('match')).toBe(true);
    expect(menuLit('cpiv')).toBe(false);
    expect(menuLit('landing')).toBe(false);
  });
  it('carries the count of what is waiting behind Menu', () => {
    const c = bar('report', { friends: 2, chat: 3 });
    expect(c.querySelector('.is-menu')!.getAttribute('aria-label')).toBe('Menu, 5 waiting');
    openMenu(c);
    expect(c.querySelector('.menu-tile[data-screen="chat"] .nav-badge')!.textContent).toBe('3');
  });
});

describe('ScreenIcon', () => {
  it('draws a different icon for every screen', () => {
    const drawn = [...ALL, 'account' as const].map((id) => renderApp(<ScreenIcon id={id} />).container.querySelector('svg')!.innerHTML);
    expect(drawn.every(Boolean)).toBe(true);
    expect(new Set(drawn).size).toBe(drawn.length);
  });
});
