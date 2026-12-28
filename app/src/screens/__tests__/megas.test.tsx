import { describe, it, expect } from 'vitest';
import { fireEvent, waitFor } from '@testing-library/react';
import { renderApp } from '../../test/render';
import { LandingScreen } from '../LandingScreen';
import { RankingsScreen } from '../RankingsScreen';
import { isMega } from '../../lib/engine';
import { speciesOf } from '../../lib/data';
import { metaRows } from '../../lib/meta';
import { rankingsFor } from '../../lib/rankings';
import type { LeagueId } from '../../lib/types';

const mega = (ref: string) => isMega(speciesOf(ref)!);
const press = (c: HTMLElement, label: string) => fireEvent.click(c.querySelector(`[aria-label="${label}"]`)!);

describe('Megas in the rankings', () => {
  it.each<LeagueId>(['great', 'ultra', 'master'])('%s: joins them on the same scale and moves nothing else', (lg) => {
    const off = rankingsFor(lg, 'all', 'overall');
    const on = rankingsFor(lg, 'all', 'overall', true);
    expect(off.some((r) => mega(r.ref))).toBe(false);
    expect(on.filter((r) => mega(r.ref)).length).toBeGreaterThan(20);
    const rest = on.filter((r) => !mega(r.ref));
    expect(rest.map((r) => [r.ref, r.score, r.pvpokeRank, r.delta])).toEqual(off.map((r) => [r.ref, r.score, r.pvpokeRank, r.delta]));
    expect(on.map((r) => r.rank)).toEqual(on.map((_, i) => i + 1));
  });

  it('keeps a raid legendary out of a cap it cannot be had under', () => {
    const refs = (lg: LeagueId) => rankingsFor(lg, 'all', 'overall', true).map((r) => r.ref);
    expect(refs('great')).not.toContain('kyogre_primal');
    expect(refs('great')).not.toContain('mewtwo_mega_y');
    expect(refs('master')).toContain('kyogre_primal');
  });

  it('is one switch for the page: off to start, then in, then out again', () => {
    const { container } = renderApp(<RankingsScreen />);
    const total = () => container.querySelector('.pager-top')!.textContent;
    const before = total();
    const knob = container.querySelector('[role="switch"][aria-label="Include Megas"]')!;
    expect(knob.getAttribute('aria-checked')).toBe('false');
    press(container, 'Include Megas');
    expect(knob.getAttribute('aria-checked')).toBe('true');
    expect(total()).not.toBe(before);
    press(container, 'Include Megas');
    expect(knob.getAttribute('aria-checked')).toBe('false');
    expect(total()).toBe(before);
  });

  it('re-deals the landing board', async () => {
    const { container } = renderApp(<LandingScreen />);
    await waitFor(() => expect(container.querySelector('.meta-board')).toBeTruthy(), { timeout: 10_000 });
    press(container, 'Include Megas');
    const refs = [...container.querySelectorAll('.mc')].map((m) => m.getAttribute('data-ref'));
    expect(refs).toEqual(metaRows('great', 'overall', true).slice(0, refs.length).map((r) => r.ref));
  });
});
