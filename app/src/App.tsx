import { Suspense, useEffect } from 'react';
import { isChunkError, lazyChunk } from './lib/lazyChunk';
import { AppStateProvider, useAppState, type Screen } from './state/AppState';
import { ThemeProvider } from './state/ThemeContext';
import { SessionProvider, useSession } from './state/SessionContext';
import { ChannelListProvider } from './state/ChannelListContext';
import { ChatDockRequestProvider } from './state/ChatDockContext';
import { NotificationsProvider } from './state/NotificationsContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Toaster } from './components/Toaster';
import { HudGround, LoadingPanel } from './components/Hud';
import { SiteFooter } from './components/SiteFooter';
import { CommandNav } from './components/CommandNav';
import { SideNav } from './components/SideNav';
import { TabBar } from './components/TabBar';
import { useBadges } from './state/useBadges';
import { LandingScreen } from './screens/LandingScreen';
import {
  BattleScreen, BattleTrackerScreen, ChatScreen, CoresScreen, CpIvScreen, FormatBuilderScreen, FriendsScreen,
  MatchScreen, MatchmakingScreen, MovesScreen, PlayerScreen, RankingsScreen, RecordsScreen, ReportScreen,
  SignInScreen, TeamBuilderScreen, TournamentsScreen, preloadWhenIdle,
} from './screens/chunks';
import { myMatches } from './lib/matches';

// Neither is on the page for a signed-out visitor: the dock needs an account, the audit a query string.
const ChatDock = lazyChunk(() => import('./components/ChatDock').then((m) => ({ default: m.ChatDock })));
const SpriteAudit = lazyChunk(() => import('./screens/SpriteAudit').then((m) => ({ default: m.SpriteAudit })));

/** Audits reachable by query string, kept out of the nav. */
const AUDIT = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('audit');

function Screens() {
  const { state, patch } = useAppState();
  if (AUDIT === 'sprites') return <LazyScreen><SpriteAudit /></LazyScreen>;
  // Keyed on the screen id so React remounts the subtree and the enter
  // animation replays on every switch.
  switch (state.screen) {
    case 'landing':
      return <LandingScreen key="landing" />;
    case 'report':
      return <LazyScreen key="report"><ReportScreen /></LazyScreen>;
    case 'battle':
      return <LazyScreen key="battle"><BattleScreen /></LazyScreen>;
    case 'rankings':
      return <LazyScreen key="rankings"><RankingsScreen /></LazyScreen>;
    case 'gbl':
      return <LazyScreen key="gbl"><TeamBuilderScreen size={3} /></LazyScreen>;
    case 'show6':
      return <LazyScreen key="show6"><TeamBuilderScreen size={6} /></LazyScreen>;
    case 'cores':
      return <LazyScreen key="cores"><CoresScreen /></LazyScreen>;
    case 'moves':
      return <LazyScreen key="moves"><MovesScreen /></LazyScreen>;
    case 'cpiv':
      return <LazyScreen key="cpiv"><CpIvScreen /></LazyScreen>;
    case 'formats':
      return <LazyScreen key="formats"><FormatBuilderScreen /></LazyScreen>;
    case 'matchmaking':
      return <LazyScreen key="matchmaking"><MatchmakingScreen /></LazyScreen>;
    case 'match':
      // `activeMatch` is set by whoever navigates here — the row a match
      // pairs onto on the Matchmaking screen — carrying the `Match` it
      // already fetched. Reached any other way (typing the tab directly on
      // a fresh session) there is nothing to report on yet.
      return state.activeMatch ? (
        <LazyScreen key="match">
          <button className="btn btn-ghost chamfer-5 mb-4" onClick={() => patch({ screen: 'matchmaking' })}>
            ← Matches
          </button>
          <MatchScreen
            match={state.activeMatch}
            onChanged={() => {
              // `submitReport` only returns the new `MatchState`; the rest of
              // `Match` (rounds, side, etc.) does not change from reporting, so
              // re-reading the one row by id rather than re-running `myMatches`
              // would be the cheaper call — but `myMatches` is Task 4's
              // shipping surface and the only one it exposes, so this refetches
              // the list and picks the same id back out of it.
              void myMatches().then((list) => {
                patch({ activeMatch: list.find((m) => m.id === state.activeMatch?.id) ?? null });
              });
            }}
          />
        </LazyScreen>
      ) : (
        <div key="match" className="panel text-muted">
          No match selected — open one from the Matches screen.
        </div>
      );
    case 'friends':
      return <LazyScreen key="friends"><FriendsScreen /></LazyScreen>;
    case 'chat':
      return <LazyScreen key="chat"><ChatScreen /></LazyScreen>;
    case 'tournaments':
      return <LazyScreen key="tournaments"><TournamentsScreen /></LazyScreen>;
    case 'records':
      return <LazyScreen key="records"><RecordsScreen /></LazyScreen>;
    case 'tracker':
      return <LazyScreen key="tracker"><BattleTrackerScreen /></LazyScreen>;
    case 'player':
      return <LazyScreen key="player"><PlayerScreen /></LazyScreen>;
    case 'account':
      return <LazyScreen key="account"><SignInScreen /></LazyScreen>;
  }
}

/**
 * Holds the shell steady while a screen's chunk arrives.
 *
 * Sized rather than empty on purpose: these screens sit inside the shell's
 * animated container, and an unsized fallback collapses the page to the nav for
 * a frame before it snaps back to full height.
 */
function LazyScreen({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={<LoadingPanel label="Loading screen data" className="lazy-fallback" />}
    >
      {children}
    </Suspense>
  );
}

function Shell() {
  const { state, patch } = useAppState();
  const { user } = useSession();
  const badges = useBadges();
  useEffect(preloadWhenIdle, []);
  const go = (s: Screen) => patch({ screen: s, activeTournamentId: null });
  // The landing page runs its own full-bleed layout, so the shell's reading
  // measure and padding would fight it.
  const wide = state.screen === 'landing';
  return (
    <div className="flex min-h-screen flex-col font-(family-name:--font-body)">
      <HudGround />
      <div className="hud-content contents">
        <div className="app-frame">
        <SideNav screen={state.screen} badges={badges} onGo={go} />
        <div className="app-main">
        <CommandNav badges={badges} onGo={go} />
        <div className={wide ? 'relative z-[2] w-full' : 'shell mx-auto w-full px-6 pt-6 pb-16'}>
          <div
            key={state.screen}
            className={`screen-enter relative z-[2] min-w-0 ${wide ? 'max-w-none p-0' : ''}`}
          >
            {/* Inside the keyed div, so going to another screen clears it. */}
            <ErrorBoundary fallback={(e, reset) => (
              <div className="panel" role="alert">
                <div className="hud-label">This screen hit an error</div>
                <p className="text-muted">Pick another screen from the menu, or try this one again. ({e.message})</p>
                <button type="button" className="btn" onClick={isChunkError(e) ? () => window.location.reload() : reset}>Try again</button>
              </div>
            )}>
              <Screens />
            </ErrorBoundary>
          </div>
        </div>
        <SiteFooter />
        </div>
        </div>
        <TabBar screen={state.screen} badges={badges} onGo={go} />
        {/* A SIBLING of the `key={state.screen}` div above, not a child of
            it — that `key` forces React to tear the whole subtree down and
            rebuild it on every navigation, which would destroy every open
            pane, every draft, and every live `subscribeToChannel` the dock
            holds the instant someone clicked a different nav tab. Mounted
            here instead, `ChatDock` survives navigation exactly as `SideNav` and
            `SiteFooter` already do, which is the entire premise of a dock
            that "rides on top of whatever page you are on" rather than being
            its own page. See `ChatDock`'s own doc comment. */}
        {user && <Suspense fallback={null}><ChatDock /></Suspense>}
        <Toaster />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <SessionProvider>
        <ChannelListProvider>
          <NotificationsProvider>
            <AppStateProvider>
              <ChatDockRequestProvider>
                <ErrorBoundary fallback={(e) => (
                  <div className="panel" role="alert" style={{ margin: '2rem auto', maxWidth: '32rem' }}>
                    <div className="hud-label">Something went wrong</div>
                    <p className="text-muted">{e.message}</p>
                    <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>Reload</button>
                  </div>
                )}>
                  <Shell />
                </ErrorBoundary>
              </ChatDockRequestProvider>
            </AppStateProvider>
          </NotificationsProvider>
        </ChannelListProvider>
      </SessionProvider>
    </ThemeProvider>
  );
}
