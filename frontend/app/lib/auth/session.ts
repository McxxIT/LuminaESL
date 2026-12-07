"use client";

import { signInWithPassword, signOutOfApi } from "../api/auth";
import { refreshSession, setUnauthorizedHandler } from "../api/client";
import type { ApiUser } from "../api/types";
import type { Account } from "../types";

export type SessionStatus = "idle" | "loading" | "authenticated" | "anonymous";

export type SessionState = {
  status: SessionStatus;
  user: ApiUser | null;
};

/**
 * Non-secret session hint. It carries only what the UI needs to render the
 * right workspace while the access token is being re-minted; it never contains
 * a token, and every API request is still authorized server-side. Keeping it
 * means a transient failed refresh (backend cold start, offline moment,
 * proxy restart) can no longer dump a signed-in teacher on the login screen
 * and silently stop their lesson reminders.
 */
const SESSION_HINT_KEY = "lumina-session-user";

let state: SessionState = { status: "idle", user: null };
let restorePromise: Promise<ApiUser | null> | null = null;
const listeners = new Set<() => void>();

function setState(next: SessionState): void {
  state = next;
  listeners.forEach((listener) => listener());
}

function readHint(): ApiUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_HINT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ApiUser>;
    const role = parsed.role;
    if (
      typeof parsed.id !== "string" ||
      typeof parsed.email !== "string" ||
      typeof parsed.name !== "string" ||
      (role !== "admin" && role !== "manager" && role !== "teacher" && role !== "student")
    ) {
      return null;
    }
    return {
      id: parsed.id,
      email: parsed.email,
      name: parsed.name,
      role,
      status: parsed.status ?? "active",
      avatarColor: parsed.avatarColor,
      avatarUrl: parsed.avatarUrl ?? null,
      createdAt: parsed.createdAt,
    };
  } catch {
    return null;
  }
}

function writeHint(user: ApiUser): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SESSION_HINT_KEY, JSON.stringify(user));
  } catch {
    // Storage can be full or blocked; the session still works in memory.
  }
}

function clearHint(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SESSION_HINT_KEY);
  } catch {
    // Nothing to clean up.
  }
}

export function getSessionSnapshot(): SessionState {
  return state;
}

export function subscribeToSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function accountForUser(user: ApiUser): Account {
  return { email: user.email, role: user.role, name: user.name };
}

/** Restore an existing session from the httpOnly refresh cookie. Single-flight. */
export function restoreSession(): Promise<ApiUser | null> {
  if (state.status === "authenticated" && state.user) return Promise.resolve(state.user);
  if (!restorePromise) {
    restorePromise = (async () => {
      const hint = readHint();
      // Optimistically show the known workspace while the cookie is exchanged.
      if (hint) setState({ status: "authenticated", user: hint });
      else setState({ status: "loading", user: null });

      const outcome = await refreshSession();

      if (outcome.status === "refreshed") {
        const user = outcome.session.user;
        writeHint(user);
        setState({ status: "authenticated", user });
        return user;
      }

      if (outcome.status === "rejected") {
        // The server says the refresh cookie is no longer valid (expired,
        // revoked, account paused/archived). This is the only true logout.
        clearHint();
        setState({ status: "anonymous", user: null });
        return null;
      }

      // Transient failure: keep the known user signed in and let the API
      // client retry the refresh in the background.
      if (hint) return hint;

      setState({ status: "anonymous", user: null });
      return null;
    })().finally(() => {
      restorePromise = null;
    });
  }
  return restorePromise;
}

export async function signIn(email: string, password: string): Promise<ApiUser> {
  const session = await signInWithPassword(email, password);
  writeHint(session.user);
  setState({ status: "authenticated", user: session.user });
  return session.user;
}

export async function signOut(): Promise<void> {
  try {
    await signOutOfApi();
  } finally {
    clearHint();
    setState({ status: "anonymous", user: null });
  }
}

setUnauthorizedHandler(() => {
  clearHint();
  setState({ status: "anonymous", user: null });
});
