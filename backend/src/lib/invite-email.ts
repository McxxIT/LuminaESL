export type InviteEmailInput = {
  name: string;
  link: string;
  hours: number;
  schoolName: string;
};

export type RenderedEmail = {
  subject: string;
  text: string;
  html: string;
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const CONTROL_OR_INVISIBLE = /[\p{Cc}\p{Cf}]/gu;
const LINK_TOKEN = /(?:https?:\/\/|www\.|mailto:)\S*/gi;

/**
 * Display-only cleaning for the greeting: stored names are never rewritten.
 * Removes header-injection controls, bidi/zero-width spoofing and link tokens,
 * collapses whitespace and caps the result at 80 code points.
 */
export function sanitizeDisplayName(value: string): string {
  const cleaned = value
    .normalize("NFKC")
    .replace(CONTROL_OR_INVISIBLE, " ")
    .replace(LINK_TOKEN, " ")
    .replace(/\s+/g, " ")
    .trim();
  const capped = Array.from(cleaned).slice(0, 80).join("");
  return capped.length > 0 ? capped : "there";
}

/**
 * Invitation email. Carries the single-use link and its expiry; never a
 * password and never the inviter's personal data.
 */
export function renderInviteEmail({
  name,
  link,
  hours,
  schoolName,
}: InviteEmailInput): RenderedEmail {
  const subject = "Set your Lumina ESL password";
  const safeName = sanitizeDisplayName(name);
  const text = [
    `Hello ${safeName},`,
    "",
    `An account has been created for you at ${schoolName}.`,
    "Open this link to set your password and activate your account:",
    "",
    link,
    "",
    `The link works once and expires in ${hours} hours.`,
    "If you did not expect this email, you can ignore it.",
  ].join("\n");
  const safeLink = escapeHtml(link);
  const html = [
    `<p>Hello ${escapeHtml(safeName)},</p>`,
    `<p>An account has been created for you at ${escapeHtml(schoolName)}.</p>`,
    "<p>Open this link to set your password and activate your account:</p>",
    `<p><a href="${safeLink}">${safeLink}</a></p>`,
    `<p>The link works once and expires in ${hours} hours.</p>`,
    "<p>If you did not expect this email, you can ignore it.</p>",
  ].join("\n");
  return { subject, text, html };
}
