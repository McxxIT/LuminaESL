"use client";

import { useState } from "react";
import Icon from "../Icon";
import Spinner from "./Spinner";
import { requestPasswordReset } from "../../lib/api/auth";
import { ApiError } from "../../lib/api/client";
import { isDemoMode } from "../../lib/auth/mode";

/** Matches the backend policy (`backend/src/lib/password.ts`): length only. */
const MIN_LENGTH = 10;
const MAX_LENGTH = 128;
const COOLDOWN_MESSAGE = "A reset link was just sent. Wait a minute and try again.";

/** `a***@example.com`: enough for the owner to recognize the address. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at <= 0) return email;
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  return `${local[0]}${"*".repeat(Math.max(local.length - 1, 1))}@${domain}`;
}

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 429) return COOLDOWN_MESSAGE;
    if (error.status === 0) return error.message;
    return error.message || "Could not send the reset link.";
  }
  return "Could not reach the server. Check your connection and try again.";
}

/**
 * Self-service password reset for every role's security card. Only API auth has
 * real passwords: demo mode renders a static explainer and never calls the API.
 *
 * Passwords are changed through an emailed single-use link — the app never asks
 * for the current password.
 */
export default function PasswordResetCard({
  email,
  onNotice,
}: {
  email: string;
  onNotice?: (message: string) => void;
}) {
  if (isDemoMode()) {
    return <section className="panel student-panel student-settings-card" data-testid="password-demo-card">
      <div className="panel-header"><div><h2>Password</h2><p>Demo mode — passwords are not enforced</p></div></div>
      <p className="student-form-note">In the demo any non-empty password signs you in, so there is nothing to change here. Real accounts reset their password from a single-use link sent to their email.</p>
    </section>;
  }
  return <PasswordResetForm email={email} onNotice={onNotice} />;
}

function PasswordResetForm({
  email,
  onNotice,
}: {
  email: string;
  onNotice?: (message: string) => void;
}) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [message, setMessage] = useState("");

  async function request(): Promise<void> {
    if (state === "sending") return;
    setState("sending");
    setMessage("");
    try {
      const outcome = await requestPasswordReset();
      if (!outcome.sent) {
        setState("error");
        setMessage(outcome.error ?? "The reset email could not be sent. Try again in a moment.");
        return;
      }
      setState("sent");
      setMessage("Check your inbox for a reset link. It works once and expires in 60 minutes.");
      onNotice?.("Reset link sent. Check your email to choose a new password.");
    } catch (caught) {
      setState("error");
      setMessage(errorMessage(caught));
    }
  }

  const busy = state === "sending";

  return <section className="panel student-panel student-settings-card" data-testid="password-reset-card">
    <div className="panel-header"><div><h2>Password &amp; security</h2><p>Sign in password, changed by email</p></div><span className="metric-icon green"><Icon name="shield" /></span></div>
    <div className="settings-security-row">
      <div>
        <strong>Account password</strong>
        <p>We&apos;ll email a single-use link to <strong>{maskEmail(email)}</strong>. The link expires in 60 minutes and signs out every device.</p>
      </div>
      <button
        type="button"
        className="secondary-button"
        onClick={request}
        disabled={busy}
        aria-busy={busy || undefined}
        data-testid="password-reset-button"
      >
        {busy ? <><Spinner />Sending…</> : <><Icon name="lock" size={15} /> Send reset link</>}
      </button>
    </div>
    <p className="student-form-note">
      Passwords use {MIN_LENGTH} to {MAX_LENGTH} characters. This app never asks for your current password.
    </p>
    {message && (
      <p
        className={state === "error" ? "form-error" : "student-form-note"}
        role={state === "error" ? "alert" : "status"}
        data-testid={state === "error" ? "password-reset-error" : "password-reset-sent"}
      >
        {message}
      </p>
    )}
  </section>;
}
