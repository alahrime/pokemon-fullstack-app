import { lazyChunk } from '../lib/lazyChunk';
import type { Screen } from '../state/AppState';

/**
 * Every screen but landing, each in its own chunk.
 *
 * Two different savings. Rankings, the team builders, Cores and Moves carry
 * `rankings.json` or `teams.json`, megabytes that must stay out of the entry
 * chunk. The rest are only code, but the entry is parsed before anything is
 * drawn, so code for a screen nobody has opened is time taken from the first.
 *
 * What splitting would cost is a loading panel on the way in, and preloading is
 * what avoids it: `preloadScreen` runs when the pointer or focus reaches a link
 * to a screen, and `preloadWhenIdle` fetches the two most visited ones once the
 * page has settled.
 */
export const ReportScreen = lazyChunk(() => import('./ReportScreen').then((m) => ({ default: m.ReportScreen })));
export const BattleScreen = lazyChunk(() => import('./BattleScreen').then((m) => ({ default: m.BattleScreen })));
export const RankingsScreen = lazyChunk(() => import('./RankingsScreen').then((m) => ({ default: m.RankingsScreen })));
export const TeamBuilderScreen = lazyChunk(() => import('./TeamBuilderScreen').then((m) => ({ default: m.TeamBuilderScreen })));
export const CoresScreen = lazyChunk(() => import('./CoresScreen').then((m) => ({ default: m.CoresScreen })));
export const MovesScreen = lazyChunk(() => import('./MovesScreen').then((m) => ({ default: m.MovesScreen })));
export const CpIvScreen = lazyChunk(() => import('./CpIvScreen').then((m) => ({ default: m.CpIvScreen })));
export const FormatBuilderScreen = lazyChunk(() => import('./FormatBuilderScreen').then((m) => ({ default: m.FormatBuilderScreen })));
// This does not keep @supabase/supabase-js out of the entry: SessionProvider is mounted at the root.
export const SignInScreen = lazyChunk(() => import('./SignInScreen').then((m) => ({ default: m.SignInScreen })));
export const MatchmakingScreen = lazyChunk(() => import('./MatchmakingScreen').then((m) => ({ default: m.MatchmakingScreen })));
export const MatchScreen = lazyChunk(() => import('./MatchScreen').then((m) => ({ default: m.MatchScreen })));
export const PlayerScreen = lazyChunk(() => import('./PlayerScreen').then((m) => ({ default: m.PlayerScreen })));
export const RecordsScreen = lazyChunk(() => import('./RecordsScreen').then((m) => ({ default: m.RecordsScreen })));
export const BattleTrackerScreen = lazyChunk(() => import('./BattleTrackerScreen').then((m) => ({ default: m.BattleTrackerScreen })));
export const TournamentsScreen = lazyChunk(() => import('./TournamentsScreen').then((m) => ({ default: m.TournamentsScreen })));
export const ChatScreen = lazyChunk(() => import('./ChatScreen').then((m) => ({ default: m.ChatScreen })));
export const FriendsScreen = lazyChunk(() => import('./FriendsScreen').then((m) => ({ default: m.FriendsScreen })));
/** The landing page's board, which is where its rankings.json is. */
export const MetaBoard = lazyChunk(() => import('./MetaBoard'));

const CHUNKS: Record<Screen, { preload: () => Promise<void> }> = {
  landing: MetaBoard,
  report: ReportScreen,
  battle: BattleScreen,
  rankings: RankingsScreen,
  gbl: TeamBuilderScreen,
  show6: TeamBuilderScreen,
  cores: CoresScreen,
  moves: MovesScreen,
  cpiv: CpIvScreen,
  formats: FormatBuilderScreen,
  matchmaking: MatchmakingScreen,
  match: MatchScreen,
  friends: FriendsScreen,
  chat: ChatScreen,
  tournaments: TournamentsScreen,
  records: RecordsScreen,
  tracker: BattleTrackerScreen,
  player: PlayerScreen,
  account: SignInScreen,
};

/** Fetch a screen's chunk ahead of a likely visit. Safe to call as often as the pointer moves. */
export const preloadScreen = (screen: Screen) => void CHUNKS[screen].preload();

/** Report and Battle are code only, no data artefact, so they are cheap to have ready. Returns a cancel function. */
export function preloadWhenIdle(): () => void {
  const run = () => { preloadScreen('report'); preloadScreen('battle'); };
  // Safari has no requestIdleCallback.
  if (typeof requestIdleCallback !== 'function') {
    const id = setTimeout(run, 2000);
    return () => clearTimeout(id);
  }
  const id = requestIdleCallback(run, { timeout: 5000 });
  return () => cancelIdleCallback(id);
}
