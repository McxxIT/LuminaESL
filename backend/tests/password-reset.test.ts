import { describe, expect, it, vi } from "vitest";
import { createArrayMailer, type Mailer } from "../src/lib/mailer";
import { generateToken } from "../src/lib/tokens";
import { renderPasswordResetEmail } from "../src/lib/password-reset-email";
import {
  DEFAULT_PASSWORD_RESET_COOLDOWN_SECONDS,
  PASSWORD_RESET_ROW_RETENTION_DAYS,
  PASSWORD_RESET_TTL_MINUTES,
  RESET_SEND_FAILED_MESSAGE,
  deliverPasswordReset,
  resetExpiry,
  resetLink,
  resolveResetCooldown,
  resolveResetTtl,
  shouldExposeResetLink,
} from "../src/lib/password-reset";

function spyLogger() {
  const lines: string[] = [];
  const record = (...args: unknown[]) => {
    lines.push(JSON.stringify(args));
  };
  return {
    lines,
    logger: {
      info: vi.fn(record),
      warn: vi.fn(record),
      error: vi.fn(record),
      debug: vi.fn(record),
    },
  };
}

describe("reset token settings", () => {
  it("should default to a 60-minute link and a 60-second cooldown", () => {
    expect(PASSWORD_RESET_TTL_MINUTES).toBe(60);
    expect(DEFAULT_PASSWORD_RESET_COOLDOWN_SECONDS).toBe(60);
    expect(resolveResetTtl({})).toBe(60);
    expect(resolveResetCooldown({})).toBe(60);
  });

  it("should honor explicit env overrides, including a zero cooldown", () => {
    expect(resolveResetTtl({ PASSWORD_RESET_TTL_MINUTES: 5 })).toBe(5);
    expect(resolveResetCooldown({ PASSWORD_RESET_COOLDOWN_SECONDS: 2 })).toBe(2);
    expect(resolveResetCooldown({ PASSWORD_RESET_COOLDOWN_SECONDS: 0 })).toBe(0);
  });

  it("should expire 60 minutes after issue", () => {
    const now = new Date("2026-12-10T10:00:00.000Z");
    expect(resetExpiry(now, 60).toISOString()).toBe("2026-12-10T11:00:00.000Z");
    expect(resetExpiry(now, 5).toISOString()).toBe("2026-12-10T10:05:00.000Z");
  });

  it("should keep a 7-day row retention window", () => {
    expect(PASSWORD_RESET_ROW_RETENTION_DAYS).toBe(7);
  });
});

describe("reset link", () => {
  it("should build a fragment link and normalize trailing slashes", () => {
    expect(resetLink("https://school.example", "abc")).toBe(
      "https://school.example/#reset-password=abc",
    );
    expect(resetLink("https://school.example///", "abc")).toBe(
      "https://school.example/#reset-password=abc",
    );
  });

  it("should never put the token in a query string or path segment", () => {
    const link = resetLink("https://school.example", "tok");
    expect(link).toContain("/#reset-password=");
    expect(link).not.toContain("?");
  });

  it("should accept the 43-character token the generator produces", () => {
    const token = generateToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    // Comfortably inside the confirm schema's 20-128 bound.
    expect(token.length).toBeGreaterThanOrEqual(20);
    expect(token.length).toBeLessThanOrEqual(128);
  });
});

describe("reset link exposure", () => {
  it("should expose the link only outside production with a non-smtp mailer and a successful send", () => {
    for (const nodeEnv of ["production", "development", "test"] as const) {
      for (const mailerKind of ["smtp", "log", "array"] as const) {
        for (const sent of [true, false]) {
          const expected = sent && mailerKind !== "smtp" && nodeEnv !== "production";
          expect(shouldExposeResetLink({ nodeEnv, mailerKind, sent })).toBe(expected);
        }
      }
    }
  });

  it("should never expose the link for a failed send", () => {
    expect(
      shouldExposeResetLink({ nodeEnv: "development", mailerKind: "array", sent: false }),
    ).toBe(false);
  });
});

describe("reset email", () => {
  it("should render the link, the expiry and the sign-out warning", () => {
    const rendered = renderPasswordResetEmail({
      name: "Ada Lovelace",
      link: "https://school.example/#reset-password=tok",
      minutes: 60,
      schoolName: "Lumina ESL",
    });
    expect(rendered.subject).toBe("Reset your Lumina ESL password");
    expect(rendered.text).toContain("Hello Ada Lovelace,");
    expect(rendered.text).toContain("https://school.example/#reset-password=tok");
    expect(rendered.text).toContain("expires in 60 minutes");
    expect(rendered.text).toContain("signed out");
    expect(rendered.html).toContain("Ada Lovelace");
  });

  it("should sanitise the greeting and escape the HTML body", () => {
    const rendered = renderPasswordResetEmail({
      name: "Evil\r\nBcc: x http://evil.example <script>alert(1)</script>",
      link: "https://school.example/#reset-password=tok",
      minutes: 60,
      schoolName: "Lumina ESL",
    });
    const greeting = rendered.text.split("\n")[0] ?? "";
    expect(greeting.startsWith("Hello Evil")).toBe(true);
    expect(greeting).not.toContain("\r");
    expect(greeting).not.toContain("http");
    expect(rendered.html).toContain("&lt;script&gt;");
    expect(rendered.html).not.toContain("<script>");
    // The greeting falls back when only invisible characters were supplied.
    expect(
      renderPasswordResetEmail({
        name: "   ",
        link: "x",
        minutes: 60,
        schoolName: "Lumina ESL",
      }).text,
    ).toContain("Hello there,");
  });
});

describe("deliverPasswordReset", () => {
  const env = {
    NODE_ENV: "development" as const,
    APP_URL: "http://localhost:3000",
    CORS_ORIGIN: "",
  };
  const user = { name: "Ada <Lovelace>", email: "ada@example.com" };

  it("should send one message and return the dev link for a non-production array mailer", async () => {
    const mailer = createArrayMailer();
    const { logger, lines } = spyLogger();
    const token = generateToken();

    const outcome = await deliverPasswordReset({
      mailer,
      env,
      log: logger,
      user,
      token,
    });

    expect(outcome).toEqual({
      sent: true,
      mode: "array",
      link: `http://localhost:3000/#reset-password=${token}`,
    });
    expect(mailer.outbox).toHaveLength(1);
    expect(mailer.outbox[0]?.to).toBe(user.email);
    expect(mailer.outbox[0]?.text).toContain(token);
    expect(lines.join("\n")).not.toContain(token);
  });

  it("should never throw, return a link, or leak details when the send fails", async () => {
    const mailer = createArrayMailer();
    const { logger, lines } = spyLogger();
    const token = generateToken();
    mailer.failNext(Object.assign(new Error("SMTP secret detail"), { code: "EAUTH" }));

    const outcome = await deliverPasswordReset({
      mailer,
      env,
      log: logger,
      user,
      token,
    });

    expect(outcome).toEqual({
      sent: false,
      mode: "array",
      error: RESET_SEND_FAILED_MESSAGE,
    });
    expect(logger.warn).toHaveBeenCalledTimes(1);
    const output = lines.join("\n");
    expect(output).not.toContain(token);
    expect(output).not.toContain("reset-password");
    expect(output).not.toContain(user.email);
    expect(output).not.toContain("SMTP secret detail");
    expect(output).toContain("EAUTH");
  });

  it("should hide the link in production and whenever the mailer is smtp", async () => {
    const token = generateToken();
    const { logger } = spyLogger();

    const prod = await deliverPasswordReset({
      mailer: createArrayMailer(),
      env: { ...env, NODE_ENV: "production" as const },
      log: logger,
      user,
      token,
    });
    expect(prod).toEqual({ sent: true, mode: "array" });

    const smtpMailer: Mailer = { kind: "smtp", async send() {} };
    const smtp = await deliverPasswordReset({
      mailer: smtpMailer,
      env,
      log: logger,
      user,
      token,
    });
    expect(smtp).toEqual({ sent: true, mode: "smtp" });
  });
});
