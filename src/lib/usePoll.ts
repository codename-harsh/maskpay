import { useCallback, useEffect, useRef } from "react";

/** An untouched page asks less often, because every check costs store quota. */
export const pace = (interval: number, touched: number) =>
  Date.now() - touched > 5 * 60000 ? interval * 2.5 : interval;

/**
 * Runs `task` now and then again and again while the tab is visible. The task
 * gets its timeout in ms and returns false when there is nothing left to watch.
 * Returns a function that asks for a run right away.
 */
export function usePoll(
  task: (patience: number) => Promise<boolean>,
  interval: number,
) {
  const latest = useRef(task);
  const run = useRef(() => {});
  useEffect(() => {
    latest.current = task;
  });
  useEffect(() => {
    let disposed = false;
    let pending = false;
    let again = false;
    let failures = 0;
    let touched = Date.now();
    let next: ReturnType<typeof setTimeout>;
    async function go() {
      if (pending || disposed || document.hidden) return;
      clearTimeout(next);
      pending = true;
      again = false;
      let wait = pace(interval, touched);
      let more = true;
      try {
        // Replies are quick. Give up early once, then allow for a slow network.
        more = await latest.current(failures ? 10000 : 5000);
        failures = 0;
      } catch (reason) {
        failures++;
        const stalled =
          reason instanceof Error && reason.name === "TimeoutError";
        // A stalled request already used up the wait.
        wait =
          stalled && failures === 1
            ? 0
            : Math.min(60000, interval * 2 ** failures);
      } finally {
        pending = false;
      }
      if (disposed) return;
      if (again) void go();
      else if (more) next = setTimeout(go, wait);
    }
    // A change made during a run needs one more run, not a second loop.
    run.current = () => {
      touched = Date.now();
      again = true;
      void go();
    };
    const resume = () => {
      touched = Date.now();
      void go();
    };
    const first = setTimeout(go);
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    return () => {
      disposed = true;
      clearTimeout(first);
      clearTimeout(next);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
    };
  }, [interval]);
  return useCallback(() => run.current(), []);
}
