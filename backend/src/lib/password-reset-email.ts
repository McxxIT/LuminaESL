import { escapeHtml } from "./email-html.js";
import { sanitizeDisplayName, type RenderedEmail } from "./invite-email.js";

export type PasswordResetEmailInput = {
  name: string;
  link: string;
  minutes: number;
  schoolName: string;
};

/**
 * Self-service password reset email. Carries the single-use link and its
 * expiry; never a password and never the requester's address or IP.
 */
export function renderPasswordResetEmail({
  name,
  link,
  minutes,
  schoolName,
}: PasswordResetEmailInput): RenderedEmail {
  const safeName = sanitizeDisplayName(name);
  const safeSchool = sanitizeDisplayName(schoolName);
  const subject = `Reset your ${safeSchool} password`;
  const text = [
    `Hello ${safeName},`,
    "",
    `We received a request to reset the password for your ${safeSchool} account.`,
    "Open this link to choose a new password:",
    "",
    link,
    "",
    `The link works once and expires in ${minutes} minutes.`,
    "If you did not ask for this, ignore this email — your password is unchanged.",
    "Every device signed in to your account will be signed out after you choose a new password.",
  ].join("\n");
  const safeLink = escapeHtml(link);
  const html = [
    `<p>Hello ${escapeHtml(safeName)},</p>`,
    `<p>We received a request to reset the password for your ${escapeHtml(safeSchool)} account.</p>`,
    "<p>Open this link to choose a new password:</p>",
    `<p><a href="${safeLink}">${safeLink}</a></p>`,
    `<p>The link works once and expires in ${minutes} minutes.</p>`,
    "<p>If you did not ask for this, ignore this email — your password is unchanged.</p>",
    "<p>Every device signed in to your account will be signed out after you choose a new password.</p>",
  ].join("\n");
  return { subject, text, html };
}
