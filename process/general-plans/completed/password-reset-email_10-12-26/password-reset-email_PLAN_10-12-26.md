---
name: plan:password-reset-email
description: "COMPLEX plan: replace in-app password change with an emailed single-use reset link (purpose=reset tokens, public + authenticated request routes, confirm route, fragment-hash reset screen, removal of change-password API/UI)"
date: 10-12-26
feature: none (cross-cutting auth)
phase: "single-complex-plan"
status: COMPLETE 11-12-26 (implemented and verified)
---

# Email-link Password Reset — Plan

**Date**: 10-12-26
**Complexity**: COMPLEX (backend auth + mail, frontend auth screens, e2e/smoke, docs)
**Status**: COMPLETE — implemented 11-12-26; verification matrix run (see Outcome)

## TL;DR

Signed-in password change moves **out of the app and into the inbox**. Removing the current in-app form means the app no longer asks for `currentPassword`; instead:

1. A signed-in user clicks **Send reset link** in Settings → Security (or Profile → Password & security). The API issues a single-use `reset` token (hashed, 60-minute TTL, 60-second cooldown) and emails `${APP_URL}/#reset-password=<token>`.
2. A signed-out user clicks **Forgot password?** on the login screen, enters their email, and always gets the same generic confirmation. The same token/email machinery runs, but no link is ever returned (no account-existence oracle).
3. The link opens a full-screen **Reset password** screen (reusing the `SetPasswordScreen` shell). On submit the token is consumed, the password hash is replaced, **every refresh token is revoked** (all devices signed out), and the user is sent to sign in.
4. The old `POST /auth/change-password`, `PasswordChangeCard`, and the dedicated in-app `Change password` page are **deleted**. The admin-only `POST /users/:id/reset-password` (direct set) stays as the recovery path.

No database migration: `auth_tokens.purpose` already allows `'reset'` (`backend/src/db/schema.ts:159`).

## Current Behaviour (verified)

- `auth_tokens` is `(userId, tokenHash unique, purpose, expiresAt, usedAt, createdAt)` with a check constraint allowing exactly `'invite'` and `'reset'` — the reset purpose is already legal (`backend/src/db/schema.ts:140-162`).
- Invite plumbing already implements the whole pattern: hashed token issue with row lock + cooldown + lazy cleanup (`backend/src/lib/invites.ts:129-177`), conditional single-use consume (`:210-230`), base-URL resolution from `APP_URL`/`CORS_ORIGIN` (`:44-51`), fragment link `/#set-password=<token>` (`:35-37`), non-throwing delivery with masked logging (`:249-287`), and an escaped text+HTML email renderer (`backend/src/lib/invite-email.ts`).
- `POST /auth/set-password` activates an **invited** user, revokes their refresh tokens, and audits `user.invite_accepted` (`backend/src/routes/auth.ts:419-460`).
- `POST /auth/change-password` requires `currentPassword`, rotates only the caller's cookie, revokes other sessions, and audits `user.password_changed` (`backend/src/routes/auth.ts:508-560`). Frontend calls it from `PasswordChangeCard` (`frontend/app/components/shared/PasswordChangeCard.tsx`), mounted on the dedicated `ChangePasswordPage` (`frontend/app/components/shared/ChangePasswordPage.tsx`), which `LuminaApp` routes on `activeNav === "Change password"` (`frontend/app/components/LuminaApp.tsx:448-470`).
- `SetPasswordScreen` already handles the whole `#set-password=<token>` UX: hash read in an effect with `hashchange` support (`LuminaApp.tsx:75-90`), token kept in state, fragment cleared before the request, success screen + "Continue to sign in" (`frontend/app/components/SetPasswordScreen.tsx`). `frontend/app/lib/auth/invite-hash.ts` validates the fragment; `frontend/tests/invite-hash.test.ts` asserts `#reset-password=` is currently rejected.
- `LoginScreen` already has a dead "Forgot password?" button that fakes a message (`frontend/app/components/LoginScreen.tsx:57`).
- `ActivityAction` already includes `user.password_reset` (used by the admin route, `backend/src/routes/users.ts:761`).
- The dev/smoke mailer is `array` (in-memory outbox read by smoke, `backend/scripts/smoke.ts:66-79,1463-1502`); production uses `smtp`; default dev is `log` (no body logged).
- E2E API suite rewrites the password via the in-app form today (`frontend/e2e/api/auth.spec.ts:105-140`); demo regression asserts the dedicated page and explainer (`frontend/e2e/demo/regression.spec.ts:99-110,421-426`).

## Decisions

| # | Decision | Why |
|---|---|---|
| D1 | **Email-only**: no in-app current-password form anywhere | Requested product direction; a compromised session can no longer rotate the password without the mailbox |
| D2 | Reuse `auth_tokens` with `purpose='reset'` | Capability already in the schema and token helpers; **zero migration** |
| D3 | Three routes: `POST /auth/forgot-password` (public), `POST /auth/password-reset` (authenticated, no body), `POST /auth/password-reset/confirm` (public) | Separate public vs self entry points keep the no-oracle rule out of the authenticated path and avoid an ambiguous prefix in `isPublicAuthPath` |
| D4 | Public forgot **always** answers `202 { success: true }` after validation, for unknown/invited/paused/archived/active emails alike; no link ever in that body | No account-existence oracle; invited users must use their invite link |
| D5 | Authenticated request returns `{ sent, mode, link? }`; `link` only when `NODE_ENV !== "production"` **and** mailer kind `!== "smtp"` | Same rule as invites (`shouldExposeInviteLink`, `invites.ts:76-85`); safe because the actor is the account owner — and it keeps local dev/e2e/smoke usable under `MAIL_MAILER=log/array` |
| D6 | Reset token: 32-byte base64url, stored as SHA-256 hex, **single use**, TTL 60 min (`PASSWORD_RESET_TTL_MINUTES`), per-user cooldown 60 s (`PASSWORD_RESET_COOLDOWN_SECONDS`); issuing expires the user's other open reset tokens | Mirrors invite semantics; bounds token lifetime and mail-bombing; env-overridable so smoke can use 2 s |
| D7 | Wrong/used/expired/wrong-purpose token, or non-active user → one `400 INVALID_OR_EXPIRED_TOKEN` message | Same no-oracle shape as `invalidInviteToken()` |
| D8 | Confirming a reset revokes **all** refresh tokens and issues no session | Every device must sign in with the new password; matches `set-password` |
| D9 | Delete `POST /auth/change-password` + `changePasswordSchema` + `changePassword()` + `PasswordChangeCard` + `ChangePasswordPage` and their nav/breadcrumb branches | Single app is the only client; leaving the route alive keeps a bypass of the email-only policy |
| D10 | Tokens never travel in query strings, logs, or responses in production; email uses the **fragment** `#reset-password=<token>` | Fragments are not sent to servers, access logs, or `Referer` |
| D11 | Localized user copy: card says "We'll email a single-use reset link to <masked email>"; the confirm screen shows the 10–128 char policy and "all devices will sign out" | The deleted page carried the only visible policy text; it moves to the screen/email |

## Touchpoints

Create:

| File | Role |
|---|---|
| `backend/src/lib/password-reset.ts` | Constants, `resetLink`, issue/lock/find/consume (purpose `reset`), `deliverPasswordReset`, `shouldExposeResetLink` |
| `backend/src/lib/password-reset-email.ts` | `renderPasswordResetEmail` (text + escaped HTML) |
| `backend/tests/password-reset.test.ts` | Pure unit tests: TTL, link shape, cooldown math, exposure rule, email escaping/sanitizing |
| `frontend/app/components/shared/PasswordResetCard.tsx` | Shared security card: demo explainer / "Send reset link" / success + error states |
| `frontend/tests/password-reset.test.ts` | `readPasswordResetToken` + `clearAuthHash` unit tests |

Modify:

| File | Change |
|---|---|
| `backend/src/config/env.ts` | Optional `PASSWORD_RESET_TTL_MINUTES`, `PASSWORD_RESET_COOLDOWN_SECONDS` (preprocess like invites) |
| `backend/.env.example` | Document both, with defaults |
| `backend/src/lib/activity.ts` | Add `user.password_reset_requested` to the union |
| `backend/src/lib/password.ts` | Remove `changePasswordSchema` (keep `resetPasswordSchema` for the admin route) |
| `backend/src/routes/auth.ts` | Remove change-password route/keys/import; add 3 routes + schemas + limiter keys (registered under the existing `/auth` prefix — `routes/index.ts` needs no change) |
| `backend/tests/auth-lifecycle.test.ts` | Drop/replace the change-password limiter-key test |
| `backend/tests/contract.test.ts` | Swap route-existence + validation rows for the three new routes |
| `backend/tests/password.test.ts` | Drop `changePasswordSchema` cases |
| `backend/scripts/smoke.ts` | Replace the change-password block with the full reset lifecycle via the array outbox |
| `frontend/app/lib/api/auth.ts` | Replace `changePassword` with `forgotPassword`, `requestPasswordReset`, `resetPasswordWithToken` |
| `frontend/app/lib/api/client.ts` | `isPublicAuthPath` gains `/auth/forgot-password` and `/auth/password-reset/confirm` (exact prefixes) |
| `frontend/app/lib/auth/invite-hash.ts` | Add `readPasswordResetToken`; add `clearAuthHash` (keep `clearInviteHash` alias) |
| `frontend/app/components/LuminaApp.tsx` | Parse both fragments (`inviteToken` + `resetToken`); render `SetPasswordScreen mode="reset"`; delete `ChangePasswordPage` import, `Change password` nav/breadcrumb branches |
| `frontend/app/components/SetPasswordScreen.tsx` | Add `mode: "invite" \| "reset"` (copy + endpoint); reset success copy = "sign in with your new password" |
| `frontend/app/components/LoginScreen.tsx` | Real `ForgotPasswordForm` panel (email → public endpoint → generic confirmation); demo shows a demo note and makes no request |
| `frontend/app/components/student/StudentSettings.tsx` | Security tab: `PasswordResetCard` instead of navigate-to-page row |
| `frontend/app/components/teacher/TeacherSettings.tsx` | Same |
| `frontend/app/components/manager/ManagerSettings.tsx` | Same |
| `frontend/app/components/student/StudentProfile.tsx` | Security card: `PasswordResetCard` (no navigation) |
| `frontend/app/components/teacher/TeacherProfile.tsx` | Same |
| `frontend/app/globals.css` | Small additions for the login reset panel / card success state; keep `.settings-security-row` |
| `frontend/e2e/api/auth.spec.ts` | Rewrite password lifecycle around emailed reset (dev link from response) + forgot flow + replay rejection + old session revoked |
| `frontend/e2e/demo/regression.spec.ts` | Update both password blocks: demo explainer, no dedicated page, forgot-password demo message |
| `frontend/e2e/api/no-demo-seed.spec.ts` | Verify the Security tab still has no reset control in API mode (unchanged, re-run) |
| `frontend/e2e/support/fixtures.ts` | Reusable helpers: read the reset link from a `waitForApi` response, open it in a fresh context |
| `process/context/auth/jwt-cookie-flow.md` | Password paragraph: dedicated reset page + emailed link, reset revokes all sessions |
| `process/context/uxui/app-shell-and-roles.md` | Notes the account menu and the Settings tabs/security card |
| `process/context/tests/all-tests.md` | New evidence row at closeout |
| `frontend/e2e/api/auth.spec.ts` header + `process/context/auth/demo-vs-api-mode.md` | Note demo has no email reset |

Delete:

| File | Why |
|---|---|
| `frontend/app/components/shared/PasswordChangeCard.tsx` | Replaced by `PasswordResetCard` |
| `frontend/app/components/shared/ChangePasswordPage.tsx` | No in-app password page |

## Exact Changes

### 1. Backend constants + pure helpers (`backend/src/lib/password-reset.ts`)

```ts
/** Reset links expire 60 minutes after issue (overridable for smoke runs). */
export const PASSWORD_RESET_TTL_MINUTES = 60;
/** Minimum seconds between two reset links for one user. */
export const DEFAULT_PASSWORD_RESET_COOLDOWN_SECONDS = 60;
export const PASSWORD_RESET_PURPOSE = "reset";
export const RESET_SEND_FAILED_MESSAGE = "The password reset email could not be sent.";
export const RESET_ROW_RETENTION_DAYS = 7;

export function resetExpiry(now: Date, ttlMinutes: number): Date { /* … */ }
export function resetLink(baseUrl: string, token: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/#reset-password=${token}`;
}
export function resolveResetCooldown(
  env: Pick<Env, "PASSWORD_RESET_COOLDOWN_SECONDS">,
): number { /* default 60 */ }
export function shouldExposeResetLink(input: {
  nodeEnv: Env["NODE_ENV"]; mailerKind: MailerKind; sent: boolean;
}): boolean { /* !prod && kind !== "smtp" } // no actor role here: self only
export async function issuePasswordReset(tx, userId, opts): Promise<string>
export async function findPasswordResetUserId(tx, rawToken): Promise<string | null>
export async function consumePasswordReset(tx, rawToken, userId, now): Promise<boolean>
export async function deliverPasswordReset(input): Promise<{ sent: boolean; mode: MailerKind; link?: string }>
```

Issue semantics (copy invites): lock the user row `FOR UPDATE`, require `status === 'active'`, check the newest reset row against the cooldown (`429 RATE_LIMITED` with the remaining seconds — self endpoint only), expire the user's open reset rows, lazily delete rows expired > 7 days, then insert `{ userId, tokenHash: hashToken(token), purpose: "reset", expiresAt: resetExpiry(now, ttl) }`. Lock order stays **user row → token rows**, identical to invites, so the two flows cannot deadlock.

Keep `appBaseUrl()` imported from `invites.ts` (or move it to a neutral module — do not duplicate).

### 2. Email renderer (`backend/src/lib/password-reset-email.ts`)

Same escaping/sanitizing approach as `invite-email.ts` (`sanitizeDisplayName`, `escapeHtml`):

- Subject: `Reset your Lumina ESL password`
- Text/HTML: greeting, "We received a request to reset the password for your Lumina ESL account.", the link, "The link works once and expires in 60 minutes.", "If you didn't request this, ignore this email — your password is unchanged.", "All devices signed in to your account will be signed out after you choose a new password."

### 3. Routes (`backend/src/routes/auth.ts`)

```ts
const forgotPasswordSchema = z.object({
  email: z.string().trim().email().transform((v) => v.toLowerCase()),
}).strict();

const passwordResetConfirmSchema = z.object({
  token: z.string().min(20).max(128),
  password: passwordSchema,
}).strict();
```

Limiter keys (same style as `loginRateLimitKey`): `auth-forgot-password:${ip}:${keyDigest(email)}`, `auth-password-reset:${ip}:${keyDigest(sub)}`, `auth-reset-confirm:${ip}`. All three register `preHandler: enforceIpCeiling` + `config: { rateLimit: authRateLimit(key) }`.

**`POST /auth/forgot-password`** (public)

1. Parse body; look up `users` by email.
2. If the user exists **and** `status === 'active'`: run `issuePasswordReset` (skip silently while the cooldown is open — never a 429 here) inside a transaction; audit `user.password_reset_requested`; `await deliverPasswordReset(...)` with the user's name/email.
3. Always `reply.code(202).send({ success: true })`. Mail failures log one warning with the error code only (`errorCode` pattern) — never the address/token/body.

**`POST /auth/password-reset`** (authenticated)

1. `preHandler: [enforceIpCeiling, app.authenticate]`.
2. Load `request.user.sub`; require `status === 'active'` (401 otherwise, consistent with `/change-password`).
3. Issue + deliver; return `{ sent, mode, link? }` (link per D5).
4. Cooldown conflict → `429 RATE_LIMITED` with remaining seconds (self request, no oracle concern).

**`POST /auth/password-reset/confirm`** (public)

1. Parse first (policy-invalid password never consumes the token) and hash the password.
2. Transaction: `findPasswordResetUserId` → `lockUserForInvite`-style lock (reuse the row lock helper or add `lockUser`) → `consumePasswordReset` → `UPDATE users SET passwordHash, updatedAt WHERE id = ? AND status = 'active'` → `revokeUserRefreshTokens` → `logActivity({ action: "user.password_reset" })`. Miss → `invalidResetToken()` (`400 INVALID_OR_EXPIRED_TOKEN`).
3. `204`; no session.

**Remove** the `POST /auth/change-password` handler, `changePasswordRateLimitKey`, and the `changePasswordSchema` import.

### 4. Env (`backend/src/config/env.ts`, `.env.example`)

Mirror the invite block:

```ts
/** Minutes a password-reset link stays valid (resolved default 60). */
PASSWORD_RESET_TTL_MINUTES: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().optional()),
/** Seconds between two reset links for one user (resolved default 60). */
PASSWORD_RESET_COOLDOWN_SECONDS: z.preprocess(emptyToUndefined, z.coerce.number().int().nonnegative().optional()),
```

`.env.example`:

```ini
# Password reset links. Defaults: links live 60 minutes, one per user per 60 s.
PASSWORD_RESET_TTL_MINUTES=60
PASSWORD_RESET_COOLDOWN_SECONDS=60
```

Production requires real mail (`MAIL_MAILER=smtp`) for both invites and resets — already documented in the mail section; add one sentence.

### 5. Frontend API client

```ts
export async function forgotPassword(email: string): Promise<void> {
  await request<{ success: boolean }>("/auth/forgot-password", {
    method: "POST", body: { email }, auth: false,
  });
}

/** Ask the server to email a single-use reset link for the signed-in user. */
export async function requestPasswordReset(): Promise<{ sent: boolean; mode: string; link?: string }> {
  return request("/auth/password-reset", { method: "POST" });
}

export async function resetPasswordWithToken(token: string, password: string): Promise<void> {
  await request<void>("/auth/password-reset/confirm", {
    method: "POST", body: { token, password }, auth: false,
  });
}
```

`isPublicAuthPath` additions: `path.startsWith("/auth/forgot-password")` and `path.startsWith("/auth/password-reset/confirm")`. **Do not** match bare `/auth/password-reset` there or the authenticated request would skip the token/refresh path.

### 6. Hash parsing (`frontend/app/lib/auth/invite-hash.ts`)

```ts
const SET_PASSWORD_HASH = /^#set-password=([A-Za-z0-9_-]{20,128})$/;
const RESET_PASSWORD_HASH = /^#reset-password=([A-Za-z0-9_-]{20,128})$/;
export function readPasswordResetToken(hash: string): string | null;
export function clearAuthHash(): void;      // same body as clearInviteHash
export const clearInviteHash = clearAuthHash; // keeps SetPasswordScreen imports valid
```

`LuminaApp` keeps two states (`inviteToken`, `resetToken`) and reads both hashes in the same effect; a `hashchange` replaces either. Priority: reset wins if both somehow present.

### 7. Reset screen (`SetPasswordScreen` generalization)

```ts
export default function SetPasswordScreen({
  token, onDone, mode = "invite",
}: { token: string; onDone: () => void; mode?: "invite" | "reset" }) {
  const copy = mode === "reset" ? {
    eyebrow: "RESET", title: "Choose a new password",
    body: `Use ${MIN_LENGTH} to ${MAX_LENGTH} characters. Every device will be signed out.`,
    successTitle: "Password updated",
    successBody: "Sign in with your email address and the new password.",
  } : { /* existing invite copy */ };
  const submitFn = mode === "reset" ? resetPasswordWithToken : setPasswordWithToken;
  // same clearAuthHash() before the request, same error mapping
}
```

`LuminaApp` renders `<SetPasswordScreen mode="reset" … />` when `resetToken` is set, before the session-restore branch (same place as the invite screen).

### 8. `PasswordResetCard` (new shared component)

Props `{ email?: string; onNotice?: (m: string) => void }`:

- **Demo mode** (`isDemoMode()`): the existing explainer copy, `data-testid="password-demo-card"`, no API call, no email.
- **API mode**: heading "Password & security", row with "Account password" + description "We'll email a single-use link to **s\*\*\*@example.com**. The link expires in 60 minutes and signs out every device.", button **Send reset link** (`data-testid="password-reset-button"`).
- On click: `requestPasswordReset()`; states `idle → sending → sent | error`. Success: "Check your inbox for a reset link. It works once and expires in 60 minutes." Keep the raw `link` out of the UI (dev link is for e2e/smoke).
- Error mapping: 429 → "A reset link was just sent. Wait a minute and try again."; network → "Could not reach the server."
- Optional dev-only anchor: only when `link` is returned **and** `process.env.NODE_ENV !== "production"`, render a small "Open reset link (dev)" link. Helps manual QA without leaking in production builds.

Replace the security card in `StudentSettings`, `TeacherSettings`, `ManagerSettings` (security tab), and the security cards in `StudentProfile` / `TeacherProfile`. These components already receive the current user via `useCurrentUser`/props, so pass `email`.

### 9. Login forgot-password panel

Replace the fake button with a two-state inline panel inside `.auth-options`:

- Collapsed: `Forgot password?` toggles `resetOpen`.
- Expanded: email input (prefilled from the sign-in email field), submit "Send reset link", cancel.
- Submit: demo → "Demo mode — reset links are not sent."; API → `forgotPassword(email)` then **always** "If an account exists for that email, we sent a reset link." (the same message for 202/network? no — network error must say "Could not reach the server").
- Disable the button while sending; leave the sign-in form untouched.

### 10. Delete the in-app change-password path

- `LuminaApp`: drop the `ChangePasswordPage` import, the `activeNav === "Change password"` branch, the breadcrumb branch, and the `"Change password"` entries in the account-menu/active-state comparisons.
- Delete `ChangePasswordPage.tsx` and `PasswordChangeCard.tsx`.
- `auth.ts`: delete `changePassword`.

### 11. Tests and smoke

**Pure unit** (`backend/tests/password-reset.test.ts`): 60-min expiry, `resetLink` = `base/#reset-password=token` and no request-header influence, cooldown math (0/positive/elapsed), exposure rule matrix (prod/smtp → no link; test/array → link; failed send → no link unless non-prod), email renderer escapes `<`, `&`, header-injection controls and link tokens, `sanitizeDisplayName` fallback "there", and token shape `{20,128}` accepted by the confirm schema.

**Contract** (`backend/tests/contract.test.ts`): `hasRoute` for the three new routes; remove the change-password rows; validation rows: forgot with bad email → 400, confirm with short password/unknown key → 400, confirm body with extra keys → 400 (all reachable without a DB).

**Smoke** (`backend/scripts/smoke.ts`): replace the change-password block (~lines 1322-1360) with:

1. Student signs in (`a`), records its cookie.
2. `POST /auth/password-reset` → 200 `{ sent: true }` + `link` (array mailer, NODE_ENV=test); read the token from the message body **and** the returned link (assert they agree, assert the DB row is `purpose='reset'`, `hashToken(token)` matches, `usedAt` null).
3. Second request inside `PASSWORD_RESET_COOLDOWN_SECONDS` → 429 `RATE_LIMITED`.
4. `POST /auth/password-reset/confirm` with a policy-invalid password → 400 and the token stays unconsumed (DB row `usedAt` null).
5. Confirm with a valid password → 204; DB row `usedAt` set; every refresh token for the user revoked; old password fails login (`401`); new password logs in.
6. Replay the same token → 400 `INVALID_OR_EXPIRED_TOKEN`.
7. `POST /auth/forgot-password` with an unknown email and with a known email → both `202 { success: true }` and **no `link`** in either body.
8. Confirm with a token from the *invite* purpose (create an invited user, copy its token) → 400 (wrong purpose).
9. Archived/paused user: `password-reset` (signed in) still works while active; after archive, confirm → 400. (Keep to what smoke fixtures already cover; do not archive the shared admin.)
10. Audit: exactly one `user.password_reset_requested` per issued link (excluding cooldown-skips) and one `user.password_reset` per successful confirm.

Also set `PASSWORD_RESET_COOLDOWN_SECONDS: "2"` in the smoke env block so step 3 can wait `RESEND_WAIT_MS` instead of 60 s.

**E2E API** (`frontend/e2e/api/auth.spec.ts`): rewrite the password-lifecycle describe:

1. Sign in as the test account; open Settings → Security; assert no `input[type="password"]` and no dedicated change-password heading.
2. Click **Send reset link**; capture the `/auth/password-reset` response body, extract `link` (dev exposure); assert 200 and `sent: true`.
3. Open the link in a **fresh browser context** (signed out); assert the `Reset password` heading; submit a weak password (client error), then a valid one; assert the success screen.
4. In the original context, reload → login screen (refresh cookie revoked).
5. Sign in with the old password → 401; with the new password → 200.
6. Re-open the same reset link → invalid/expired message (single use).
7. From the signed-out login screen, submit **Forgot password?** for the account email → generic confirmation; assert the API returned 202 and the DOM never contains a link.

**E2E demo** (`frontend/e2e/demo/regression.spec.ts`): update the two password blocks:

- Settings: Preferences/Notifications/Security tabs unchanged; the Security tab shows the demo explainer card (`password-demo-card`, "Demo mode — passwords are not enforced"), **no** password inputs, no "Send reset link" API call; there is no `Change password` heading or button anymore.
- Profile: the security card shows the explainer, no Sign out, no navigation to a missing page.
- Login: `Forgot password?` reveals the email panel; submitting in demo shows the demo note and makes **zero** `/api/v1/` calls.
- Keep the account-dropdown/viewport test; delete its `Change password` page steps (replace with a `Send reset link` presence check that makes no API call in demo).

**Frontend vitest** (`frontend/tests/password-reset.test.ts`): `readPasswordResetToken` accepts 20–128 char base64url, rejects `#set-password=`, bare token, `+`/`/`/`=`, `%20`, trailing `&next`, `#again`, duplicates; `clearAuthHash` strips only the fragment in jsdom.

### 12. Docs / context

- `process/context/auth/jwt-cookie-flow.md`: password paragraph — reset links, purpose `reset`, all-session revocation, admin reset as recovery.
- `process/context/uxui/app-shell-and-roles.md`: account dropdown + Settings tabs + security card.
- `process/context/auth/demo-vs-api-mode.md`: demo has no email; the reset card is an explainer.
- Record the verification evidence in `process/context/tests/all-tests.md` during UPDATE PROCESS.

## Verification

Run in this order; stop at the first failure.

| # | Command (repo root unless noted) | Expected |
|---|---|---|
| 1 | `npm run typecheck` | exit 0 (frontend `next typegen` + both tsc) |
| 2 | `npm run lint` | 0 errors; only the 4 known `<img>` warnings |
| 3 | `npm run test --workspace @lumina/backend` | all pass, including the new pure suite |
| 4 | `npm run test --workspace @lumina/frontend` | all pass, including the hash suite |
| 5 | `npm run smoke` | exit 0; reset lifecycle checks green; exactly-one-activity checks green |
| 6 | `npm run e2e:api` | all pass, including the rewritten password lifecycle |
| 7 | `npm run e2e:demo` | all pass, including updated regression blocks |
| 8 | Manual probe (API mode, `MAIL_MAILER=log`) | Settings → Send reset link → success copy; login forgot → generic copy; dev link opens the reset screen; resetting signs other tabs out |

Notes:

- Backend vitest keeps to pure modules (no DB), matching `invites.test.ts`; HTTP behaviour is proven by smoke + API e2e.
- The e2e API harness runs `MAIL_MAILER=log`, so the flow relies on the D5 dev link exposure; the production no-link rule is covered by the unit matrix.
- If the DB is not running, steps 5-7 cannot run; record that explicitly as unverified rather than marking the plan verified.

## Blast Radius

| Area | Impact |
|---|---|
| Auth API surface | **Breaking for any client** using `POST /auth/change-password`; the web app is the only known consumer (grep before deleting) |
| Password UX | Signed-in users can no longer change the password without mailbox access; admin `POST /users/:id/reset-password` and invite links remain recovery paths |
| Mail | Resets add load to the same SMTP transport as invites; a mail outage blocks self-service reset |
| Database | No migration; `auth_tokens` gains `reset` rows (cleaned 7 days after expiry, plus existing prune paths) |
| Sessions | Every confirmed reset revokes all refresh tokens; the access token stays valid until its TTL (15 min), so UI actions can 401 → forced sign-out (already the pattern after admin reset) |
| Rate limits | Three new per-route buckets; `enforceIpCeiling` still caps auth traffic |
| Demo mode | No email, no reset; explainer only; demo regression must assert zero API calls |
| Docs | Auth/UXUI context docs describe the old in-app path until updated |

## Risks and Mitigations

| Risk | Mitigation |
|---|---|
| Account enumeration via the forgot endpoint | Single generic 202 for every email state; no link in the body; rate-limited per IP+email; identical audit path |
| Timing oracle (known email does more work) | Accepted, same posture as `/login` (rate-limited); delivery failure never changes the response |
| Mail failure blocks reset | Generic UI copy ("couldn't send, try again"), warning log with error code only; admin direct reset remains |
| Token leakage via logs/Referer | Fragment-only link; no token in responses in production; log mailer never prints bodies |
| Brute force guessing | 32-byte random tokens, SHA-256 at rest, single use, 60-min TTL, IP ceilings |
| Email bombing | 60 s per-user cooldown, expired on issue, no 429 on the public path (silently skip) |
| Deadlock with invite flows | Same lock order (user row → token rows) in both flows |
| Invited users locked out | Forgot flow never issues for `status='invited'`; they use the invite/set-password link |
| Removing the API route breaks smoke/contract/tests | All consumers are in-repo; the plan lists each file to update |

## Out of Scope

- Admin/manager ability to trigger self-service resets for others (admin direct set already exists).
- "Remember this browser" / trusted-device lists.
- Magic-link *sign-in* (passwordless login).
- Passkey/2FA work.
- Redesigning the login screen beyond the forgot-password panel.
- Localized email templates (English only, consistent with invites).

## Implementation Order (for EXECUTE)

1. Env vars + `.env.example`; `activity.ts` action.
2. `password-reset-email.ts` + `password-reset.ts` (pure parts first, then issue/find/consume/deliver).
3. Auth routes (add three, remove change-password) + schemas + limiter keys; remove the old schema.
4. Backend pure tests + contract updates; run backend test/lint/typecheck.
5. Smoke rewrite; run `npm run smoke`.
6. Frontend API client + hash helpers + `SetPasswordScreen` mode + `LuminaApp` routing.
7. `PasswordResetCard` + all five call sites; delete `PasswordChangeCard`/`ChangePasswordPage`; login forgot panel; CSS.
8. Frontend unit tests; e2e API rewrite; demo regression updates.
9. Run the full verification matrix.
10. UPDATE PROCESS: context docs, evidence row, archive this plan folder.

## Resume Handoff

- **Plan**: `process/general-plans/active/password-reset-email_10-12-26/password-reset-email_PLAN_10-12-26.md`
- **Pre-state**: `main` == `developing` == `479b55c` (form alignment fix), clean tree.
- **Next action**: COMPLETE — implemented and verified 11-12-26; archived to `process/general-plans/completed/`. See Outcome.
- **Blocking unknowns**: none. SMTP credentials are needed only to manually verify real delivery in a deployed environment.
- **Do not start** by deleting `PasswordChangeCard` before the replacement card and route wiring exist, or the Settings/Profile pages will not compile mid-phase.

## Outcome

**COMPLETE 11-12-26.** Implemented as planned; no database migration was needed (`auth_tokens.purpose` already allowed `reset`, verified on the local `lumina` DB).

### Verification evidence (2026-12-11, local `lumina` DB with `DATABASE_URL` overridden)

| Gate | Result |
|---|---|
| Backend typecheck / lint / vitest | pass; 236 tests / 27 files |
| Frontend typecheck / lint / vitest | pass; 200 tests (4 known `<img>` lint warnings) |
| `npm run smoke` | 17/18 domains, 1153 checks; auth domain **78 checks PASS**; only `lessons` failed because the run started 09:05 and `nextSlot(0)` schedules today at 08:00 (time-of-day fixture, not this change) |
| `npm run e2e:api` — `auth.spec.ts` | 5/5, including "emails a reset link that signs the account out everywhere" |
| `npm run e2e:api` — remaining 15 files | 47/48; the one failure is the pre-existing `credit-concurrency` absence test (see Known gaps) |
| `npm run e2e:demo` | 32/32 |
| `git diff --check` | clean |

### Deviations

- `lockUserForInvite` was renamed to `lockUser` (pure rename; context docs updated).
- E2E sets `PASSWORD_RESET_COOLDOWN_SECONDS=0` in `frontend/playwright.config.ts`; the application default stays 60 s.
- `process/context/uxui/app-shell-and-roles.md` needed no edit — it contains no password/security-card content.

### Known gaps (resolved via backlog)

- `credit-concurrency.spec.ts` "two concurrent absences" is red at HEAD: it creates a lesson dated yesterday, while `POST /lessons` gained the past-slot guard in `39510fc` (2026-12-09). Backlog: `process/features/launch-readiness/backlog/e2e-absence-past-lesson-guard_NOTE_11-12-26.md`.
- API e2e on a large dev DB still fails `cache-keys` / `no-demo-seed` on the localStorage quota (existing note `e2e-api-cache-quota_NOTE_26-11-26.md`).
- A developer `backend/.env` with real Google OAuth credentials makes `/auth/google/status` report `configured: true` and pops the one-time Google Meet dialog, timing out teacher specs; `frontend/playwright.config.ts` now clears those variables for the suite.

## Phase Completion Rules

- A phase is NOT complete until its verification gates pass and the evidence is recorded in `process/context/tests/all-tests.md`.
- This single-plan task ran the standard loop: research → innovate → plan → PVL → execute → EVL → UPDATE PROCESS (archived 11-12-26).
