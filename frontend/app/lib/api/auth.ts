import { request, setAccessToken } from "./client";
import type { AuthResponse, MeResponse } from "./types";

export async function signInWithPassword(
  email: string,
  password: string,
): Promise<AuthResponse> {
  const session = await request<AuthResponse>("/auth/login", {
    method: "POST",
    body: { email, password },
    auth: false,
  });
  setAccessToken(session.accessToken);
  return session;
}

/**
 * Accept an invitation: set the first password with the single-use token from
 * the link. Public (no session); answers 204 and does not sign the person in.
 */
export async function setPasswordWithToken(token: string, password: string): Promise<void> {
  await request<void>("/auth/set-password", {
    method: "POST",
    body: { token, password },
    auth: false,
  });
}

export async function signOutOfApi(): Promise<void> {
  try {
    await request<{ success: boolean }>("/auth/logout", { method: "POST" });
  } finally {
    setAccessToken(null);
  }
}

export async function fetchMe(): Promise<MeResponse> {
  return request<MeResponse>("/auth/me");
}

/**
 * Ask for a password-reset link while signed out. Public; the server always
 * answers 202 and never reveals whether the address has an account.
 */
export async function forgotPassword(email: string): Promise<void> {
  await request<{ success: boolean }>("/auth/forgot-password", {
    method: "POST",
    body: { email },
    auth: false,
  });
}

export type PasswordResetRequestOutcome = {
  sent: boolean;
  mode: string;
  error?: string;
  /** Present only outside production when mail is not really sent (dev/e2e). */
  link?: string;
};

/** Ask the server to email a single-use reset link to the signed-in user. */
export async function requestPasswordReset(): Promise<PasswordResetRequestOutcome> {
  return request<PasswordResetRequestOutcome>("/auth/password-reset", {
    method: "POST",
  });
}

/**
 * Finish a reset with the single-use token from the emailed link. Public; answers
 * 204, revokes every refresh token, and does not sign the person in.
 */
export async function resetPasswordWithToken(
  token: string,
  password: string,
): Promise<void> {
  await request<void>("/auth/password-reset/confirm", {
    method: "POST",
    body: { token, password },
    auth: false,
  });
}
