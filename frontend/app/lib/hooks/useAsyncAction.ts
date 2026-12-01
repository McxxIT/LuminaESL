"use client";

import { useCallback, useRef, useState } from "react";

/**
 * Runs an action at most once at a time.
 *
 * The returned `pending` flag drives disabled/busy UI, and a second call made
 * while the first is still running resolves to `undefined` without touching the
 * action. This guards buttons that fire async work (form submissions, row
 * actions, downloads) against double clicks.
 *
 * The action may return a value or a promise; sync results still flip `pending`
 * for the duration of the call so the UI can settle consistently.
 */
export function useAsyncAction<Args extends unknown[], Result>(
  action: (...args: Args) => Result | Promise<Result>,
): { pending: boolean; run: (...args: Args) => Promise<Result | undefined> } {
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);

  const run = useCallback(async (...args: Args): Promise<Result | undefined> => {
    if (inFlight.current) return undefined;
    inFlight.current = true;
    setPending(true);
    try {
      return await action(...args);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }, [action]);

  return { pending, run };
}
