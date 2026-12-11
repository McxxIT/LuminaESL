import { afterEach, describe, expect, test } from "vitest";
import {
  clearAuthHash,
  readPasswordResetToken,
  readSetPasswordToken,
} from "@/app/lib/auth/invite-hash";
import { maskEmail } from "@/app/components/shared/PasswordResetCard";

const token = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcd"; // 42 chars, base64url alphabet

describe("readPasswordResetToken", () => {
  test("should accept only a well-formed #reset-password hash", () => {
    expect(readPasswordResetToken(`#reset-password=${token}`)).toBe(token);
  });

  test("rejects a missing or different prefix", () => {
    expect(readPasswordResetToken("")).toBeNull();
    expect(readPasswordResetToken(token)).toBeNull();
    expect(readPasswordResetToken(`#set-password=${token}`)).toBeNull();
    expect(readPasswordResetToken(`reset-password=${token}`)).toBeNull();
    expect(readSetPasswordToken(`#reset-password=${token}`)).toBeNull();
  });

  test("enforces 20-128 characters", () => {
    expect(readPasswordResetToken(`#reset-password=${"a".repeat(19)}`)).toBeNull();
    expect(readPasswordResetToken(`#reset-password=${"a".repeat(20)}`)).toBe("a".repeat(20));
    expect(readPasswordResetToken(`#reset-password=${"a".repeat(128)}`)).toBe("a".repeat(128));
    expect(readPasswordResetToken(`#reset-password=${"a".repeat(129)}`)).toBeNull();
  });

  test("rejects bad characters and extra parameters", () => {
    expect(readPasswordResetToken(`#reset-password=${token.slice(0, 30)}+/=`)).toBeNull();
    expect(readPasswordResetToken(`#reset-password=${token}%20`)).toBeNull();
    expect(readPasswordResetToken(`#reset-password=${token}&next=/admin`)).toBeNull();
    expect(readPasswordResetToken(`#reset-password=${token}#again`)).toBeNull();
    expect(readPasswordResetToken(`#reset-password=${token}&reset-password=${token}`)).toBeNull();
  });
});

describe("clearAuthHash", () => {
  // Vitest runs in `node`, so provide the two globals `clearAuthHash` touches.
  const fakeWindow = (initial: string) => {
    let href = initial;
    const url = () => new URL(href, "http://localhost");
    return {
      window: {
        get location() {
          const parsed = url();
          return { pathname: parsed.pathname, search: parsed.search };
        },
        history: {
          replaceState: (_state: unknown, _title: string, next: string) => {
            href = next;
          },
        },
        href: () => href,
      },
    };
  };

  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  test("should strip the fragment and keep the path and query", () => {
    const fake = fakeWindow("/?google=connected#reset-password=abc");
    (globalThis as { window?: unknown }).window = fake.window;
    clearAuthHash();
    expect(fake.window.href()).toBe("/?google=connected");
  });

  test("should keep a clean path untouched", () => {
    const fake = fakeWindow("/login");
    (globalThis as { window?: unknown }).window = fake.window;
    clearAuthHash();
    expect(fake.window.href()).toBe("/login");
  });
});

describe("maskEmail", () => {
  test("should keep the first local character and the domain", () => {
    expect(maskEmail("student@lumina.school")).toBe("s******@lumina.school");
    expect(maskEmail("a@b.test")).toBe("a*@b.test");
  });

  test("should return the input unchanged when it is not an address", () => {
    expect(maskEmail("not-an-email")).toBe("not-an-email");
    expect(maskEmail("")).toBe("");
  });
});
