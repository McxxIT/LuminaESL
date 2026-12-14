"use client";

import { FormEvent, useState } from "react";
import Icon from "./Icon";
import AuthPrivacyLink from "./shared/AuthPrivacyLink";
import Brand from "./shared/Brand";
import { PasswordInput } from "./shared/PasswordInput";
import Spinner from "./shared/Spinner";
import { ApiError } from "../lib/api/client";
import { forgotPassword } from "../lib/api/auth";
import { isDemoMode } from "../lib/auth/mode";
import { usePublicBranding } from "../lib/hooks/usePublicBranding";
import { accountForUser, signIn } from "../lib/auth/session";
import { findUserByEmail, getSchoolSnapshot } from "../lib/school";
import type { Account } from "../lib/types";

const RESET_GENERIC_MESSAGE = "If an account exists for that email, we sent a single-use reset link.";

export default function LoginScreen({ onLogin }: { onLogin: (account: Account) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetSending, setResetSending] = useState(false);
  const [resetMessage, setResetMessage] = useState("");
  const [resetFailed, setResetFailed] = useState(false);
  const demoMode = isDemoMode();
  const branding = usePublicBranding();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (demoMode) {
      // Any person in the shared school can sign in (demo: any non-empty password).
      const user = findUserByEmail(getSchoolSnapshot(), email);
      if (!user || !password.trim()) {
        setError("Use a registered Lumina account and password.");
        return;
      }
      if (user.status !== "active") {
        setError("This account is paused. Contact your school manager.");
        return;
      }
      onLogin({ email: user.email, role: user.role, name: user.name });
      return;
    }

    setSubmitting(true);
    try {
      const user = await signIn(email, password);
      onLogin(accountForUser(user));
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Could not sign in. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  function openReset() {
    setResetEmail(email);
    setResetMessage("");
    setResetFailed(false);
    setResetOpen(true);
  }

  async function sendReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResetMessage("");
    setResetFailed(false);

    // Demo has no mail and no accounts behind passwords: never call the API.
    if (demoMode) {
      setResetMessage("Demo mode — reset links are not sent. Any non-empty password signs you in.");
      return;
    }

    setResetSending(true);
    try {
      await forgotPassword(resetEmail);
      setResetMessage(RESET_GENERIC_MESSAGE);
    } catch (cause) {
      setResetFailed(true);
      setResetMessage(
        cause instanceof ApiError && cause.status === 0
          ? cause.message
          : "Could not reach the server. Check your connection and try again.",
      );
    } finally {
      setResetSending(false);
    }
  }

  return <main className="auth-shell"><section className="auth-card">
    <Brand variant="auth" schoolName={branding.schoolName} logoUrl={branding.logoUrl} />
    <div className="auth-heading"><p className="eyebrow">WELCOME BACK</p><h1>Sign in to your workspace</h1><p>Manage lessons, students, and progress in one focused place.</p></div>
    <form className="auth-form" onSubmit={submit}>
      <label>Email address<input type="email" placeholder="you@lumina.school" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
      <label>Password<PasswordInput placeholder="Enter your password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
      <div className="auth-options"><label className="checkbox-label"><input type="checkbox" /> Remember me</label><button type="button" className="text-button" onClick={openReset} aria-expanded={resetOpen} aria-controls="forgot-password-form">Forgot password?</button></div>
      {error && <p className="auth-error" role="alert">{error}</p>}
      <button type="submit" className="primary-button auth-submit" disabled={submitting} aria-busy={submitting || undefined}>{submitting ? <><Spinner />Signing in…</> : <>Sign in <Icon name="arrow" size={16} /></>}</button>
    </form>
    {resetOpen && <form id="forgot-password-form" className="auth-form auth-forgot-panel" onSubmit={sendReset} data-testid="forgot-password-form">
      <p className="auth-note">Enter your account email and we&apos;ll send a single-use reset link. It expires in 60 minutes.</p>
      <label>Email address<input type="email" placeholder="you@lumina.school" value={resetEmail} onChange={(event) => setResetEmail(event.target.value)} required /></label>
      {resetMessage && <p className={resetFailed ? "auth-error" : "auth-note"} role={resetFailed ? "alert" : "status"} data-testid="forgot-password-message">{resetMessage}</p>}
      <div className="auth-options">
        <button type="submit" className="primary-button" disabled={resetSending} aria-busy={resetSending || undefined}>{resetSending ? <><Spinner />Sending…</> : <>Send reset link <Icon name="arrow" size={15} /></>}</button>
        <button type="button" className="text-button" onClick={() => setResetOpen(false)}>Cancel</button>
      </div>
    </form>}
    {!demoMode && <p className="auth-note">Invited? Open the link in your invitation email to set your password.</p>}
    <p className="auth-note">Demo accounts: admin@lumina.school · manager@lumina.school · manager2@lumina.school · teacher@lumina.school · student@lumina.school</p>
    <AuthPrivacyLink />
  </section></main>;
}
