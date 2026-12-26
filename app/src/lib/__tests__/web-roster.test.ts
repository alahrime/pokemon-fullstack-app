import { afterEach, describe, expect, it } from 'vitest';
import { WEB_DEFAULT, WEB_MAX, addToWeb, readWebs, removeFromWeb, webRefs, writeWebs } from '../webRoster';

const ranked = Array.from({ length: 300 }, (_, i) => `r${i + 1}`);
const legal = new Set([...ranked, 'off1', 'off2']);

afterEach(() => localStorage.clear());

describe('the counter web roster', () => {
  it('is the head of the ranking until edited', () => {
    expect(webRefs(WEB_DEFAULT, ranked, legal)).toEqual(ranked.slice(0, 24));
  });
  it('takes picks from anywhere, in rank order with the unranked last', () => {
    const w = addToWeb(addToWeb({ ...WEB_DEFAULT, top: 2 }, 'off1'), 'r90');
    expect(webRefs(w, ranked, legal)).toEqual(['r1', 'r2', 'r90', 'off1']);
  });
  it('keeps an exclusion out however far the ranking is filled in, until it is added back', () => {
    const w = removeFromWeb({ ...WEB_DEFAULT, top: 5 }, 'r3');
    expect(webRefs({ ...w, top: 100 }, ranked, legal)).not.toContain('r3');
    expect(webRefs({ ...addToWeb(w, 'r3'), top: 0 }, ranked, legal)).toEqual(['r3']);
  });
  it('gives up the tail of the ranking, never a hand pick, at the cap', () => {
    const refs = webRefs(addToWeb({ ...WEB_DEFAULT, top: WEB_MAX }, 'off1'), ranked, legal);
    expect(refs).toHaveLength(WEB_MAX);
    expect(refs).toContain('off1');
    expect(refs).not.toContain('r200');
  });
  it('hides a pick that is not eligible now without forgetting it', () => {
    const w = addToWeb({ ...WEB_DEFAULT, top: 0 }, 'off2');
    expect(webRefs(w, ranked, new Set(ranked))).toEqual([]);
    expect(webRefs(w, ranked, legal)).toEqual(['off2']);
  });
  it('survives a round trip, and a corrupt entry', () => {
    const w = addToWeb(WEB_DEFAULT, 'off1');
    writeWebs({ great: w });
    expect(readWebs()).toEqual({ great: w });
    localStorage.setItem('paragon.web.v1', '{"great":{"top":"x"},"ultra":null}');
    expect(readWebs()).toEqual({});
    localStorage.setItem('paragon.web.v1', 'nope');
    expect(readWebs()).toEqual({});
  });
});
