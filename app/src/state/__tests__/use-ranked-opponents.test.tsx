import { describe, expect, it } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { cachedOpponents, rankedOpponents, scanOpponents } from '../../lib/engine';
import { useRankedOpponents } from '../useRankedOpponents';

const NO_CHARGES: string[] = [];

describe('useRankedOpponents', () => {
  it('renders before the scan, then lands the same list the direct call returns', async () => {
    const { result } = renderHook(() => useRankedOpponents('medicham', 'great', 0, 'either', NO_CHARGES, false));
    expect(result.current).toEqual({ relevance: [], scanning: true });
    await waitFor(() => expect(result.current.scanning).toBe(false), { timeout: 15_000 });
    expect(result.current.relevance.length).toBeGreaterThan(0);
    expect(result.current.relevance).toBe(rankedOpponents('medicham', 'great', 0, 'either', Infinity, NO_CHARGES, false));
  });

  it('has a finished scan on the first render', () => {
    const list = rankedOpponents('registeel', 'great', 0, 'break', Infinity, NO_CHARGES, false);
    const { result } = renderHook(() => useRankedOpponents('registeel', 'great', 0, 'break', NO_CHARGES, false));
    expect(result.current).toEqual({ relevance: list, scanning: false });
  });

  it('caches nothing from a scan that was abandoned part way', () => {
    const scan = scanOpponents('sableye', 'ultra', 0, 'bulk', Infinity);
    for (let i = 0; i < 5; i++) scan.next();
    expect(cachedOpponents('sableye', 'ultra', 0, 'bulk', Infinity)).toBeUndefined();
  });
});
