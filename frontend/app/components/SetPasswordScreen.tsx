"use client";

import { FormEvent, useState } from "react";
import Icon from "./Icon";
import AuthPrivacyLink from "./shared/AuthPrivacyLink";
import Brand from "./shared/Brand";
import { PasswordInput } from "./shared/PasswordInput";
import Spinner from "./shared/Spinner";
import { ApiError } from "../lib/api/client";
import { resetPasswordWithToken, setPasswordWithToken } from "../lib/api/auth";
import { clearAuthHash } from "../lib/auth/invite-hash";
import { usePublicBranding } from "../lib/hooks/usePublicBranding";

const MIN_LENGTH = 10;
const MAX_LENGTH = 128;

type Mode = "invite" | "reset";

type Copy = {
  eyebrow: string;
  title: string;
  body: string;
  submit: string;
  successTestId: string;
  successEyebrow: string;
  successTitle: string;
  successBody: string;
  invalidLink: string;
};

const COPY: Record<Mode, Copy> = {
  invite: {
    eyebrow: "WELCOME",
    title: "Set your password",
    body: `Choose a password with ${MIN_LENGTH} to ${MAX_LENGTH} characters to activate your account.`,
    submit: "Set password",
    successTestId: "set-password-success",
    successEyebrow: "ALL SET",
    successTitle: "Password set",
    successBody:
      "Your account is active. Sign in with your email address and the password you just chose.",
    invalidLink:
      "This invitation link is invalid or has expired. Ask your school contact to send a new one.",
  },
  reset: {
    eyebrow: "RESET",
    title: "Choose a new password",
    body: `Use ${MIN_LENGTH} to ${MAX_LENGTH} characters. Every device signed in to your account will be signed out.`,
    submit: "Update password",
    successTestId: "password-reset-success",
    successEyebrow: "ALL SET",
    successTitle: "Password updated",
    successBody:
      "Sign in with your email address and the new password. Every other device was signed out.",
    invalidLink:
      "This password reset link is invalid or has expired. Request a new one from the sign-in screen.",
  },
};

/**
 * API mode only. Shown when the page was opened from an auth link
 * (`/#set-password=<token>` or `/#reset-password=<token>`). The token stays in
 * component state so a policy error can be corrected and retried; the fragment
 * is cleared before the request.
 */
export default function SetPasswordScreen({
  token,
  onDone,
  mode = "invite",
}: {
  token: string;
  onDone: () => void;
  mode?: Mode;
}) {
  const copy = COPY[mode];
  const branding = usePublicBranding();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }
    if (password.length < MIN_LENGTH || password.length > MAX_LENGTH) {
      setError(`Use ${MIN_LENGTH} to ${MAX_LENGTH} characters.`);
      return;
    }

    // Take the token out of the address bar and history before it goes anywhere.
    clearAuthHash();
    setSubmitting(true);
    try {
      if (mode === "reset") {
        await resetPasswordWithToken(token, password);
      } else {
        await setPasswordWithToken(token, password);
      }
      setDone(true);
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === "VALIDATION_ERROR") {
        setError(`Use ${MIN_LENGTH} to ${MAX_LENGTH} characters.`);
      } else if (cause instanceof ApiError && cause.status === 0) {
        setError(cause.message);
      } else {
        setError(copy.invalidLink);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return <main className="auth-shell"><section className="auth-card">
    <Brand variant="auth" schoolName={branding.schoolName} logoUrl={branding.logoUrl} />
    {done ? (
      <div data-testid={copy.successTestId}>
        <div className="auth-heading"><p className="eyebrow">{copy.successEyebrow}</p><h1>{copy.successTitle}</h1><p>{copy.successBody}</p></div>
        <button type="button" className="primary-button auth-submit" onClick={onDone}>Continue to sign in <Icon name="arrow" size={16} /></button>
      </div>
    ) : (
      <>
        <div className="auth-heading"><p className="eyebrow">{copy.eyebrow}</p><h1>{copy.title}</h1><p>{copy.body}</p></div>
        <form className="auth-form" onSubmit={submit} data-testid="set-password-form">
          <label>New password<PasswordInput autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
          <label>Confirm password<PasswordInput autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} required /></label>
          {error && <p className="auth-error" role="alert" data-testid="set-password-error">{error}</p>}
          <button type="submit" className="primary-button auth-submit" disabled={submitting} aria-busy={submitting || undefined}>{submitting ? <><Spinner />Saving…</> : <>{copy.submit} <Icon name="arrow" size={16} /></>}</button>
        </form>
        <p className="auth-note"><button type="button" className="text-button" onClick={onDone}>Back to sign in</button></p>
      </>
    )}
    <AuthPrivacyLink />
  </section></main>;
}
