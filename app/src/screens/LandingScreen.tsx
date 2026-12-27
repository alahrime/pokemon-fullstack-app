import { Suspense } from 'react';
import { useAppState } from '../state/AppState';
import { LoadingPanel } from '../components/Hud';
import { LEAGUE_BY_ID } from '../lib/data';
import { lazyChunk } from '../lib/lazyChunk';

/**
 * The way in: the live meta, not a splash.
 *
 * Someone arriving wants to know what is strong right now, in the league they
 * play, so the board starts straight under the nav and the cards are up before
 * any scrolling. The league tabs and the search that filters the cards
 * (`DeckSearch`) are both in the nav; nothing goes between it and the board.
 *
 * The board is its own chunk because it reads rankings.json, which must stay
 * out of the entry chunk.
 */
const MetaBoard = lazyChunk(() => import('./MetaBoard'));

export function LandingScreen() {
  const { state } = useAppState();
  return (
    <div className="landing-board-wrap">
      <h1 className="sr-only">{LEAGUE_BY_ID.get(state.league)!.name} live rankings</h1>
      <Suspense fallback={<LoadingPanel label="Loading the live rankings" className="lazy-fallback" />}>
        <MetaBoard />
      </Suspense>
    </div>
  );
}
