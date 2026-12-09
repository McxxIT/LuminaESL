import { afterEach, describe, expect, test, vi } from "vitest";
import { markGooglePromptSeen, shouldPromptForGoogle } from "@/app/lib/auth/google-prompt";

/** Minimal localStorage stand-in for the node test environment. */
function installStorage(): Map<string, string> {
  const store = new Map<string, string>();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
    },
  });
  return store;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("google prompt marker", () => {
  test("is inert during server rendering (no window)", () => {
    expect(shouldPromptForGoogle("teacher-1")).toBe(false);
  });

  test("prompts a teacher who has not seen it", () => {
    installStorage();
    expect(shouldPromptForGoogle("teacher-1")).toBe(true);
  });

  test("does not prompt again after the marker is written", () => {
    installStorage();
    markGooglePromptSeen("teacher-1");
    expect(shouldPromptForGoogle("teacher-1")).toBe(false);
  });

  test("tracks each teacher separately", () => {
    installStorage();
    markGooglePromptSeen("teacher-1");
    expect(shouldPromptForGoogle("teacher-1")).toBe(false);
    expect(shouldPromptForGoogle("teacher-2")).toBe(true);
  });

  test("stays safe when storage is blocked", () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => {
          throw new Error("blocked");
        },
        setItem: () => {
          throw new Error("blocked");
        },
      },
    });
    expect(shouldPromptForGoogle("teacher-1")).toBe(false);
    expect(() => markGooglePromptSeen("teacher-1")).not.toThrow();
  });
});
