import { describe, expect, it } from "vitest";
import {
  decryptToken,
  encryptToken,
  googleAuthUrl,
  googleConnectScope,
  googleScopeGrantsCalendarEvents,
  googleTokenKey,
  signGoogleState,
  verifyGoogleState,
  type GoogleCalendarConfig,
} from "../src/lib/google-calendar";

const KEY = Buffer.alloc(32, 7);
const SECRET = "test-secret-that-is-long-enough-to-pass";

const config: GoogleCalendarConfig = {
  clientId: "client-id.apps.googleusercontent.com",
  clientSecret: "client-secret",
  redirectUri: "http://localhost:4000/api/v1/auth/google/callback",
  timezone: "Asia/Singapore",
  tokenKey: KEY,
};

describe("refresh-token encryption", () => {
  it("round-trips a refresh token", () => {
    const encrypted = encryptToken("1//refresh-token-value", KEY);
    expect(encrypted.startsWith("v1:")).toBe(true);
    expect(encrypted).not.toContain("refresh-token-value");
    expect(decryptToken(encrypted, KEY)).toBe("1//refresh-token-value");
  });

  it("uses a fresh IV per encryption", () => {
    expect(encryptToken("same", KEY)).not.toBe(encryptToken("same", KEY));
  });

  it("rejects a tampered payload", () => {
    const encrypted = encryptToken("token", KEY);
    // Flip the first IV character rather than the last payload character: the
    // final base64url character can carry unused padding bits, so changing it
    // does not always change the decoded bytes.
    const parts = encrypted.split(":");
    const iv = parts[1] ?? "";
    parts[1] = (iv.startsWith("A") ? "B" : "A") + iv.slice(1);
    expect(() => decryptToken(parts.join(":"), KEY)).toThrow();
  });

  it("rejects the wrong key", () => {
    const encrypted = encryptToken("token", KEY);
    expect(() => decryptToken(encrypted, Buffer.alloc(32, 8))).toThrow();
  });

  it("rejects an unknown format", () => {
    expect(() => decryptToken("plain-token", KEY)).toThrow();
  });
});

describe("googleTokenKey", () => {
  it("uses an explicit 32-byte base64 key", () => {
    const explicit = Buffer.alloc(32, 5).toString("base64");
    expect(googleTokenKey({ GOOGLE_TOKEN_ENCRYPTION_KEY: explicit, JWT_SECRET: SECRET })).toEqual(
      Buffer.alloc(32, 5),
    );
  });

  it("derives a deterministic key from JWT_SECRET when unset", () => {
    const first = googleTokenKey({ JWT_SECRET: SECRET });
    const second = googleTokenKey({ JWT_SECRET: SECRET });
    expect(first).toHaveLength(32);
    expect(first).toEqual(second);
    expect(googleTokenKey({ JWT_SECRET: `${SECRET}-rotated` })).not.toEqual(first);
  });
});

describe("googleConnectScope", () => {
  it("maps admin to the school account and teacher to a personal account", () => {
    expect(googleConnectScope("admin")).toBe("school");
    expect(googleConnectScope("teacher")).toBe("teacher");
  });

  it("rejects every other role", () => {
    for (const role of ["manager", "student", "", "unknown"]) {
      expect(googleConnectScope(role), role).toBeNull();
    }
  });
});

describe("OAuth state", () => {
  it("round-trips the user id", () => {
    const state = signGoogleState("user-1", SECRET);
    expect(verifyGoogleState(state, SECRET)).toBe("user-1");
  });

  it("rejects a tampered state", () => {
    const state = signGoogleState("user-1", SECRET);
    expect(verifyGoogleState(`${state}x`, SECRET)).toBeNull();
    expect(verifyGoogleState(state, `${SECRET}-other`)).toBeNull();
    expect(verifyGoogleState(undefined, SECRET)).toBeNull();
    expect(verifyGoogleState("not-a-state", SECRET)).toBeNull();
  });

  it("rejects an expired state", () => {
    const now = Date.now();
    const state = signGoogleState("user-1", SECRET, now);
    expect(verifyGoogleState(state, SECRET, now + 11 * 60_000)).toBeNull();
  });
});

describe("googleAuthUrl", () => {
  it("requests offline calendar access with a consent prompt", () => {
    const url = new URL(googleAuthUrl(config, "state-value"));
    expect(url.origin).toBe("https://accounts.google.com");
    expect(url.searchParams.get("client_id")).toBe(config.clientId);
    expect(url.searchParams.get("redirect_uri")).toBe(config.redirectUri);
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("scope")).toContain(
      "https://www.googleapis.com/auth/calendar.events",
    );
    expect(url.searchParams.get("access_type")).toBe("offline");
    expect(url.searchParams.get("prompt")).toBe("consent");
    expect(url.searchParams.get("state")).toBe("state-value");
  });
});

describe("googleScopeGrantsCalendarEvents", () => {
  it("accepts the requested calendar.events scope", () => {
    expect(
      googleScopeGrantsCalendarEvents(
        "openid email https://www.googleapis.com/auth/calendar.events",
      ),
    ).toBe(true);
  });

  it("accepts a broader calendar grant that includes events", () => {
    expect(
      googleScopeGrantsCalendarEvents(
        "https://www.googleapis.com/auth/calendar",
      ),
    ).toBe(true);
  });

  it("rejects identity-only grants (the reported callback scope)", () => {
    expect(
      googleScopeGrantsCalendarEvents(
        "email https://www.googleapis.com/auth/userinfo.email openid",
      ),
    ).toBe(false);
    expect(googleScopeGrantsCalendarEvents("")).toBe(false);
    expect(googleScopeGrantsCalendarEvents(undefined)).toBe(false);
  });
});
