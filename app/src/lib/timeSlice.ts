/** Time one slice may hold the main thread before yielding to input and paint. */
const SLICE_MS = 12;

/**
 * Queue a task behind whatever input and paint are waiting.
 *
 * A message rather than `setTimeout(0)`: browsers hold nested timers back 4ms
 * or more each, which between slices this short is a third of the time idle.
 */
function nextTask(run: () => void): () => void {
  if (typeof MessageChannel === 'undefined') {
    const id = setTimeout(run, 0);
    return () => clearTimeout(id);
  }
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = () => { port1.close(); run(); };
  port2.postMessage(null);
  return () => port1.close();
}

/**
 * Runs `step` until it returns true, in slices short enough that the page keeps
 * responding, and calls `onSlice` after each one. The first slice waits for the
 * current task to finish. Returns a cancel function.
 */
export function timeSlice(step: () => boolean, onSlice: (done: boolean) => void, sliceMs = SLICE_MS): () => void {
  let cancelled = false;
  let cancelTask: () => void;
  const run = () => {
    if (cancelled) return;
    const t0 = performance.now();
    let done = false;
    while (!done && performance.now() - t0 < sliceMs) done = step();
    onSlice(done);
    if (!done && !cancelled) cancelTask = nextTask(run);
  };
  // A timer for the first one, so the render that asked for the work is painted before it starts.
  const first = setTimeout(run, 0);
  cancelTask = () => clearTimeout(first);
  return () => {
    cancelled = true;
    cancelTask();
  };
}
