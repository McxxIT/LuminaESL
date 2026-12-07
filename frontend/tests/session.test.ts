import { beforeEach, describe, expect, test, vi } from "vitest";

const refreshSession = vi.fn();
const setUnauthorizedHandler = vi.fn();
const signInWithPassword = vi.fn();
const signOutOfApi = vi.fn();

vi.mock("@/app/lib/api/client", () => ({
  refreshSession: (...args: unknown[]) => refreshSession(...args),
  setUnauthorizedHandler: (...args: unknown[]) => setUnauthorizedHandler(...args),
}));

vi.mock("@/app/lib/api/auth", () => ({
  signInWithPassword: (...args: unknown[]) => signInWithPassword(...args),
  signOutOfApi: (...args: unknown[]) => signOutOfApi(...args),
}));

const SESSION_HINT_KEY = "lumina-session-user";

const teacher = {
  id: "user-1",
  role: "teacher" as const,
  name: "Teacher One",
  email: "teacher@lumina.school",
  status: "active" as const,
};

const store = new Map<string, string>();
const localStorageStub = {
  get length() {
    return store.size;
  },
  clear: () => store.clear(),
  getItem: (key: string) => store.get(key) ?? null,
  key: (index: number) => [...store.keys()][index] ?? null,
  removeItem: (key: string) => void store.delete(key),
  setItem: (key: string, value: string) => void store.set(key, String(value)),
};

async function loadSession() {
  return import("@/app/lib/auth/session");
}

beforeEach(() => {
  store.clear();
  vi.resetModules();
  refreshSession.mockReset();
  setUnauthorizedHandler.mockReset();
  signInWithPassword.mockReset();
  signOutOfApi.mockReset();
  vi.stubGlobal("window", { localStorage: localStorageStub });
});

describe("restoreSession", () => {
  test("should keep a teacher signed in when the refresh call is temporarily unavailable", async () => {
    store.set(SESSION_HINT_KEY, JSON.stringify(teacher));
    refreshSession.mockResolvedValue({ status: "unavailable" });

    const session = await loadSession();
    await expect(session.restoreSession()).resolves.toMatchObject(teacher);
    expect(session.getSessionSnapshot()).toMatchObject({ status: "authenticated", user: teacher });
  });

  test("should end the session only when the server rejects the refresh cookie", async () => {
    store.set(SESSION_HINT_KEY, JSON.stringify(teacher));
    refreshSession.mockResolvedValue({ status: "rejected" });

    const session = await loadSession();
    await expect(session.restoreSession()).resolves.toBeNull();
    expect(session.getSessionSnapshot()).toEqual({ status: "anonymous", user: null });
    expect(store.has(SESSION_HINT_KEY)).toBe(false);
  });

  test("should not invent a session when no hint exists and the API is unavailable", async () => {
    refreshSession.mockResolvedValue({ status: "unavailable" });

    const session = await loadSession();
    await expect(session.restoreSession()).resolves.toBeNull();
    expect(session.getSessionSnapshot().status).toBe("anonymous");
  });

  test("should remember the signed-in user so a reload can survive a transient outage", async () => {
    signInWithPassword.mockResolvedValue({ accessToken: "token", user: teacher });

    const session = await loadSession();
    await session.signIn("teacher@lumina.school", "password");

    expect(store.get(SESSION_HINT_KEY)).toBe(JSON.stringify(teacher));
  });

  test("should clear the hint on an explicit sign-out", async () => {
    store.set(SESSION_HINT_KEY, JSON.stringify(teacher));
    signOutOfApi.mockResolvedValue(undefined);

    const session = await loadSession();
    await session.signOut();

    expect(store.has(SESSION_HINT_KEY)).toBe(false);
    expect(session.getSessionSnapshot()).toEqual({ status: "anonymous", user: null });
  });
});
