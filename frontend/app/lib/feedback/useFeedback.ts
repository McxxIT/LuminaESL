"use client";

import { useCallback, useEffect, useState } from "react";
import { fail, type ServiceResult } from "../school/services/result";
import { loadFeedback, submitFeedback, updateFeedbackStatus } from "./service";
import type {
  CreateFeedbackInput,
  FeedbackActor,
  FeedbackItem,
  FeedbackStatus,
} from "./types";

/** Loads and mutates the signed-in actor's visible feedback (admin: all, others: own). */
export function useFeedback(actor: FeedbackActor | undefined) {
  const [items, setItems] = useState<FeedbackItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Initial load and re-load when the signed-in person changes. State is only written
  // after the await so the mount effect never triggers a synchronous render cascade.
  useEffect(() => {
    let active = true;
    if (!actor) {
      const timer = window.setTimeout(() => {
        if (!active) return;
        setItems([]);
        setLoading(false);
      }, 0);
      return () => {
        active = false;
        window.clearTimeout(timer);
      };
    }

    void (async () => {
      const result = await loadFeedback(actor);
      if (!active) return;
      if (result.ok) {
        setItems(result.value);
        setError(null);
      } else {
        setError(result.error);
      }
      setLoading(false);
    })();

    return () => {
      active = false;
    };
  }, [actor]);

  /** Manual refresh for the list toolbar. */
  const refresh = useCallback(async () => {
    if (!actor) {
      setItems([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const result = await loadFeedback(actor);
    if (result.ok) {
      setItems(result.value);
      setError(null);
    } else {
      setError(result.error);
    }
    setLoading(false);
  }, [actor]);

  const submit = useCallback(
    async (input: CreateFeedbackInput): Promise<ServiceResult<FeedbackItem>> => {
      if (!actor) return fail("Sign in again to send feedback.");
      const result = await submitFeedback(actor, input);
      if (result.ok) {
        setItems((current) => [result.value, ...current]);
        setError(null);
      }
      return result;
    },
    [actor],
  );

  const changeStatus = useCallback(
    async (
      feedbackId: string,
      next: FeedbackStatus,
      note?: string,
    ): Promise<ServiceResult<FeedbackItem>> => {
      if (!actor) return fail("Sign in again to update feedback.");
      const result = await updateFeedbackStatus(actor, feedbackId, next, note);
      if (result.ok) {
        const updated = result.value;
        setItems((current) =>
          current.map((item) => (item.id === updated.id ? updated : item)),
        );
      }
      return result;
    },
    [actor],
  );

  return { items, loading, error, refresh, submit, changeStatus };
}
