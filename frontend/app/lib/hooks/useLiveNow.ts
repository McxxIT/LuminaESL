"use client";

import { useEffect, useState } from "react";

/**
 * A wall clock that re-renders on an interval. `ready` flips true after mount, so a countdown
 * can render placeholders during server rendering instead of mismatching its first paint.
 */
export function useLiveNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => new Date());
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let timer: number | undefined;
    // Start on the next tick so the first commit (and hydration) is not immediately replaced.
    const start = window.setTimeout(() => {
      setNow(new Date());
      setReady(true);
      timer = window.setInterval(() => setNow(new Date()), intervalMs);
    }, 0);
    return () => {
      window.clearTimeout(start);
      if (timer) window.clearInterval(timer);
    };
  }, [intervalMs]);

  return { now, ready };
}
