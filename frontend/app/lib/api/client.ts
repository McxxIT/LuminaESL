import type { ApiErrorBody, AuthResponse } from "./types";

/**
 * Browser-facing API base. Requests go to the Next app, which proxies
 * `/api/v1/*` to the Fastify backend (see `next.config.ts`). Keeping the API
 * same-origin is what lets the httpOnly refresh cookie work: browsers do not
 * send `SameSite=Lax` cookies on cross-site fetches, so a direct
 * `frontend.vercel.app -> backend.vercel.app` call could never refresh the
 * access token and signed users out after ~15 minutes.
 */
export const API_BASE_URL = "/api/v1";

/** Backoff between refresh retries; a temporarily unreachable API is not a logout. */
const REFRESH_RETRY_BASE_MS = 5_000;
const REFRESH_RETRY_MAX_MS = 60_000;
/** Two tabs share one rotating cookie; give the other tab's Set-Cookie a moment to land. */
const REFRESH_CONFLICT_RETRY_MS = 400;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/**
 * `refreshed`  - a new access token is in memory.
 * `unavailable` - the API/proxy is unreachable or answered 5xx/429. The session
 *                 may still be valid, so the caller must not sign the user out.
 * `rejected`   - the server definitively refused the refresh cookie (expired,
 *                 revoked, account paused/archived). Only then do we end it.
 */
export type RefreshOutcome =
  | { status: "refreshed"; session: AuthResponse }
  | { status: "unavailable" }
  | { status: "rejected" };

type RequestOptions = {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
  /** Send the access token and retry through /auth/refresh on 401. Defaults to true. */
  auth?: boolean;
};

// The access token lives in memory only. The refresh token is an httpOnly cookie
// the browser sends with `credentials: "include"`; no token touches localStorage.
let accessToken: string | null = null;
let refreshPromise: Promise<RefreshOutcome> | null = null;
let unauthorizedHandler: (() => void) | null = null;
let refreshRetryTimer: ReturnType<typeof setTimeout> | null = null;
let refreshRetryDelay = 0;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

/** Called when the server definitively rejects the session, so the store can become anonymous. */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

/** True for routes that must not wait for a token mint before they run. */
function needsAccessToken(path: string): boolean {
  // `/auth/logout` authenticates with the refresh cookie, so it must still run
  // when no access token can be minted.
  return !isPublicAuthPath(path) && !path.startsWith("/auth/logout");
}

/**
 * Off the login flow the access token lives only in memory, so a page load that
 * restores the session from the httpOnly cookie briefly has a user but no
 * token. Wait for the single-flight refresh (shared with `restoreSession`)
 * instead of firing an unauthenticated request that logs a spurious 401.
 * A definitive rejection ends the session; a transient failure lets the request
 * go out unauthenticated as before while the background retry keeps it alive.
 */
async function awaitAccessToken(): Promise<void> {
  if (accessToken) return;
  const outcome = await refreshSession();
  if (outcome.status === "rejected") {
    unauthorizedHandler?.();
    throw new ApiError(
      401,
      "UNAUTHENTICATED",
      "Your session has expired. Sign in again.",
    );
  }
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, headers, auth = true } = options;
  const guarded = auth && needsAccessToken(path);
  // Only requests that start without a token wait for a mint. A token that
  // turns out to be stale still takes the refresh-and-retry path below.
  const waitedForMint = guarded && !accessToken;
  if (waitedForMint) await awaitAccessToken();

  let response = await send(path, { method, body, headers, auth });

  if (response.status === 401 && guarded && !waitedForMint) {
    const outcome = await refreshSession();
    if (outcome.status === "refreshed") {
      response = await send(path, { method, body, headers, auth });
    } else if (outcome.status === "rejected") {
      unauthorizedHandler?.();
    }
    // `unavailable`: report the 401 to the caller without ending the session.
    // The background retry above mints a token as soon as the API is back.
  }

  return parse<T>(response);
}

/** Binary GET (downloads). Same 401 refresh contract as `request`, but returns a Blob. */
export async function requestBlob(path: string): Promise<Blob> {
  const waitedForMint = !accessToken;
  if (waitedForMint) await awaitAccessToken();

  let response = await send(path, { method: "GET", auth: true });

  if (response.status === 401 && !waitedForMint) {
    const outcome = await refreshSession();
    if (outcome.status === "refreshed") {
      response = await send(path, { method: "GET", auth: true });
    } else if (outcome.status === "rejected") {
      unauthorizedHandler?.();
    }
  }

  if (!response.ok) throw await toApiError(response);
  return response.blob();
}

/**
 * Exchange the httpOnly refresh cookie for a new access token. Single-flight
 * per tab. A transient failure keeps the session alive and schedules a retry;
 * only a definitive 401/403 ends it.
 */
export function refreshSession(): Promise<RefreshOutcome> {
  if (!refreshPromise) {
    refreshPromise = attemptRefresh(true).finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

async function attemptRefresh(canRetryConflict: boolean): Promise<RefreshOutcome> {
  let response: Response;
  try {
    response = await send("/auth/refresh", { method: "POST", auth: false });
  } catch {
    scheduleRefreshRetry();
    return { status: "unavailable" };
  }

  if (response.ok) {
    try {
      const session = await parse<AuthResponse>(response);
      setAccessToken(session.accessToken);
      resetRefreshRetry();
      return { status: "refreshed", session };
    } catch {
      scheduleRefreshRetry();
      return { status: "unavailable" };
    }
  }

  if (response.status === 401 || response.status === 403) {
    // Two tabs share one rotating cookie. If another tab refreshed a moment ago
    // this request may have carried the previous value; its new cookie is
    // already in the jar, so one short retry recovers instead of signing out.
    if (canRetryConflict) {
      await delay(REFRESH_CONFLICT_RETRY_MS);
      return attemptRefresh(false);
    }
    setAccessToken(null);
    return { status: "rejected" };
  }

  // 5xx, 429, or a proxy hiccup: the cookie was not judged. Retry in the
  // background instead of throwing the user back to the login screen.
  scheduleRefreshRetry();
  return { status: "unavailable" };
}

function scheduleRefreshRetry(): void {
  if (refreshRetryTimer !== null || typeof window === "undefined") return;
  refreshRetryDelay =
    refreshRetryDelay === 0
      ? REFRESH_RETRY_BASE_MS
      : Math.min(refreshRetryDelay * 2, REFRESH_RETRY_MAX_MS);
  refreshRetryTimer = setTimeout(() => {
    refreshRetryTimer = null;
    void refreshSession().then((outcome) => {
      if (outcome.status === "unavailable") {
        scheduleRefreshRetry();
      } else {
        refreshRetryDelay = 0;
        if (outcome.status === "rejected") unauthorizedHandler?.();
      }
    });
  }, refreshRetryDelay);
}

function resetRefreshRetry(): void {
  refreshRetryDelay = 0;
  if (refreshRetryTimer !== null) {
    clearTimeout(refreshRetryTimer);
    refreshRetryTimer = null;
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isPublicAuthPath(path: string): boolean {
  return (
    path.startsWith("/auth/login") ||
    path.startsWith("/auth/register") ||
    path.startsWith("/auth/refresh") ||
    path.startsWith("/auth/set-password") ||
    path.startsWith("/auth/forgot-password") ||
    // Only the confirm route is public; the bare `/auth/password-reset`
    // request needs the access token (and may refresh through it).
    path.startsWith("/auth/password-reset/confirm")
  );
}

async function send(path: string, options: Required<Pick<RequestOptions, "method" | "auth">> & RequestOptions): Promise<Response> {
  const { method, body, headers, auth } = options;
  const finalHeaders: Record<string, string> = { Accept: "application/json", ...headers };

  let payload: BodyInit | undefined;
  if (body instanceof FormData) {
    payload = body;
  } else if (body !== undefined) {
    finalHeaders["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }

  if (auth && accessToken) finalHeaders.Authorization = `Bearer ${accessToken}`;

  try {
    return await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: finalHeaders,
      body: payload,
      credentials: "include",
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      0,
      "NETWORK_ERROR",
      "Cannot reach the Lumina API. Check that the backend is running.",
    );
  }
}

async function parse<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T;
  if (!response.ok) throw await toApiError(response);

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = text;
    }
  }

  return payload as T;
}

async function toApiError(response: Response): Promise<ApiError> {
  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = text;
    }
  }

  const error = (payload as ApiErrorBody | null)?.error;
  return new ApiError(
    response.status,
    error?.code ?? `HTTP_${response.status}`,
    error?.message ?? `Request failed with status ${response.status}`,
    error?.details,
  );
}
