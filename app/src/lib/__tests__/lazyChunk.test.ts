import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement, Suspense } from 'react';
import { render, screen } from '@testing-library/react';
import { isChunkError, lazyChunk, recoverChunk } from '../lazyChunk';

// The message each engine gives when a stale deploy's chunk comes back as index.html.
const stale = new TypeError('Failed to fetch dynamically imported module: https://x/assets/RankingsScreen-abc.js');

describe('recoverChunk', () => {
  const reload = vi.fn();
  vi.stubGlobal('location', { ...window.location, reload });
  afterEach(() => { reload.mockClear(); sessionStorage.clear(); });

  it('recognises chunk failures across browsers, and nothing else', () => {
    expect(isChunkError(stale)).toBe(true);
    expect(isChunkError(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(isChunkError(new Error('error loading dynamically imported module'))).toBe(true);
    expect(isChunkError(new Error('x is undefined'))).toBe(false);
  });

  it('reloads once on a stale chunk and stays suspended, then lets a repeat failure through', async () => {
    let settled = false;
    void recoverChunk(stale).then(() => { settled = true; }, () => { settled = true; });
    await Promise.resolve();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(settled).toBe(false);
    // Still failing straight after the reload: no loop, the boundary gets it.
    expect(() => recoverChunk(stale)).toThrow(stale);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('rethrows ordinary errors without reloading', () => {
    const e = new Error('render bug');
    expect(() => recoverChunk(e)).toThrow(e);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('lazyChunk preload', () => {
  const show = (C: ReturnType<typeof lazyChunk>) =>
    render(createElement(Suspense, { fallback: 'loading' }, createElement(C)));

  it('renders a preloaded component at once, without its fallback', async () => {
    const load = vi.fn(async () => ({ default: () => createElement('p', null, 'ready') }));
    const C = lazyChunk(load);
    await C.preload();
    await C.preload();
    show(C);
    expect(screen.getByText('ready')).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('swallows a failed preload and loads again when the component is rendered', async () => {
    const load = vi.fn()
      .mockRejectedValueOnce(stale)
      .mockResolvedValue({ default: () => createElement('p', null, 'second try') });
    const C = lazyChunk(load);
    await C.preload();
    show(C);
    expect(await screen.findByText('second try')).toBeInTheDocument();
  });
});
