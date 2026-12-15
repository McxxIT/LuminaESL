import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  ApiError,
  getAccessToken,
  refreshSession,
  request,
  setAccessToken,
  setUnauthorizedHandler,
} from "@/app/lib/api/client";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const authBody = {
  accessToken: "fresh-access-token",
  user: {
    id: "user-1",
    role: "teacher" as const,
    name: "Teacher One",
    email: "teacher@lumina.school",
    status: "active" as const,
  },
};

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  setAccessToken(null);
  setUnauthorizedHandler(null);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("refreshSession", () => {
  test("should report a network failure as transient, not a rejected session", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

    await expect(refreshSession()).resolves.toEqual({ status: "unavailable" });
    expect(getAccessToken()).toBeNull();
  });

  test("should report a 5xx/429 as transient, not a rejected session", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: { code: "BOOM" } }, 503));

    await expect(refreshSession()).resolves.toEqual({ status: "unavailable" });
  });

  test("should retry once when another tab rotated the shared cookie", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ error: { code: "UNAUTHORIZED" } }, 401))
      .mockResolvedValueOnce(jsonResponse(authBody, 200));

    await expect(refreshSession()).resolves.toMatchObject({ status: "refreshed" });
    expect(getAccessToken()).toBe("fresh-access-token");
  });

  test("should only reject after a second definitive 401", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: { code: "UNAUTHORIZED" } }, 401));

    await expect(refreshSession()).resolves.toEqual({ status: "rejected" });
    expect(getAccessToken()).toBeNull();
  });
});

describe("request", () => {
  test("should keep the session when refresh is temporarily unavailable", async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    // No token yet, so the preflight refresh is the first call; the data request
    // then answers 401 and must not end the session or retry the refresh.
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ error: { code: "BOOM" } }, 500))
      .mockResolvedValueOnce(jsonResponse({ error: { code: "UNAUTHORIZED" } }, 401));

    await expect(request("/auth/me")).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).not.toHaveBeenCalled();
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/auth/refresh");
    expect(fetchMock.mock.calls[1]?.[0]).toBe("/api/v1/auth/me");
  });

  test("should sign out only when the server rejects the refresh cookie", async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    fetchMock.mockResolvedValue(jsonResponse({ error: { code: "UNAUTHORIZED" } }, 401));

    await expect(request("/auth/me")).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  test("should not send the data request when the refresh cookie is rejected", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: { code: "UNAUTHORIZED" } }, 401));

    await expect(request("/school/bootstrap")).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHENTICATED",
    });
    expect(fetchMock.mock.calls.map(([url]) => url)).not.toContain(
      "/api/v1/school/bootstrap",
    );
  });

  test("should mint a token before the first authenticated request after a reload", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(authBody, 200))
      .mockResolvedValueOnce(jsonResponse({ user: authBody.user }, 200));

    await expect(request("/auth/me")).resolves.toEqual({ user: authBody.user });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/auth/refresh");
    expect(fetchMock.mock.calls[1]?.[0]).toBe("/api/v1/auth/me");
    const headers = fetchMock.mock.calls[1]?.[1]?.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer fresh-access-token");
  });

  test("should retry the original request after a successful refresh", async () => {
    setAccessToken("stale-access-token");
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ error: { code: "UNAUTHORIZED" } }, 401))
      .mockResolvedValueOnce(jsonResponse(authBody, 200))
      .mockResolvedValueOnce(jsonResponse({ user: authBody.user }, 200));

    await expect(request("/auth/me")).resolves.toEqual({ user: authBody.user });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  test("should use the same-origin API base so the cookie stays first-party", async () => {
    setAccessToken("access-token");
    fetchMock.mockResolvedValueOnce(jsonResponse({ ok: true }, 200));

    await request("/auth/me");

    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/auth/me");
  });

  test("should let logout run without minting a token", async () => {
    // Logout authenticates with the httpOnly refresh cookie, so it must not
    // block on (or fail because of) a refresh it does not need.
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true }, 200));

    await expect(request("/auth/logout", { method: "POST" })).resolves.toEqual({
      success: true,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/auth/logout");
  });
});
