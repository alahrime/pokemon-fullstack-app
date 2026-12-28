import { lazy, type ComponentType } from 'react';

/**
 * `React.lazy` that survives a deploy.
 *
 * Chunk names are content-hashed, and production deploys on every push. A tab
 * opened before a deploy still holds the old entry chunk, so its next lazy
 * screen asks for `RankingsScreen-<old hash>.js` — which no longer exists, and
 * the host's SPA fallback answers with index.html (200, text/html). The browser
 * rejects that as a module: "Failed to fetch dynamically imported module".
 *
 * Retrying the same URL cannot help (the module map caches the failure, and the
 * file is gone anyway), so the fix is a reload, which picks up the new entry
 * chunk. The screen lives in the URL hash, so the reload lands on the tab that
 * was clicked. A short sessionStorage guard stops a reload loop when the chunk
 * is genuinely unreachable (offline); then the error reaches the ErrorBoundary.
 */
const KEY = 'chunk-reload-at';
const LOOP_MS = 10_000;

export const isChunkError = (e: unknown) =>
  e instanceof Error && /dynamically imported module|Importing a module script failed|error loading dynamically|Unable to preload/i.test(e.message);

export function recoverChunk<T>(e: unknown): Promise<T> {
  if (isChunkError(e)) {
    let last = 0;
    try { last = Number(sessionStorage.getItem(KEY)) || 0; } catch { /* storage blocked */ }
    if (Date.now() - last > LOOP_MS) {
      try { sessionStorage.setItem(KEY, String(Date.now())); } catch { /* storage blocked */ }
      window.location.reload();
      // Stay suspended (loading screen up) until the reload replaces the page.
      return new Promise<T>(() => {});
    }
  }
  throw e;
}

/**
 * A lazy component whose chunk can be fetched before it is needed.
 *
 * Once `preload` has landed, rendering is synchronous: React reads the module
 * through `then`, and one that calls back at once never suspends, so a
 * preloaded screen opens without a frame of its loading panel.
 *
 * A failed preload is forgotten rather than handled. Nobody has asked for the
 * screen yet, so reloading the page over it would be wrong; if they do ask, the
 * render's own load runs into the same failure and recovers.
 */
export function lazyChunk<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  let ready: { default: T } | undefined;
  let pending: Promise<void> | undefined;
  const Lazy = lazy(() => (ready
    ? ({ then: (resolve: (m: { default: T }) => void) => resolve(ready!) } as unknown as Promise<{ default: T }>)
    : load().catch((e) => recoverChunk<{ default: T }>(e))));
  const preload = () => (pending ??= load().then((m) => { ready = m; }, () => { pending = undefined; }));
  return Object.assign(Lazy, { preload });
}
