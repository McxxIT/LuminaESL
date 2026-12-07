---
name: context:auth-jwt-cookie-flow
description: "Backend login/refresh/logout/me flow, JWT claims, refresh-cookie settings, password hashing, auth env vars"
keywords: jwt, access token, refresh token, cookie, httpOnly, login, register, logout, scrypt, ACCESS_TOKEN_TTL, JWT_SECRET, change password, reset password, rate limit, AUTH_RATE_LIMIT_MAX, CORS_ORIGIN, revoke, prune
related: [context:all-auth, context:auth-roles-and-scope]
date: 24-11-26
---

# JWT + Cookie Flow

BLUF: `POST /api/v1/auth/login` returns `{accessToken, user}` and sets an httpOnly `refresh_token` cookie. The client keeps the access token in memory only and refreshes through the cookie on 401.

## Backend (`backend/src/routes/auth.ts`, `backend/src/plugins/auth.ts`)

- Routes: `/register` (retained public URL, always `403 FORBIDDEN`; no schema, no session, no account), `/login`, `/refresh`, `/logout`, `/me` (user + teacher/student profile), `/change-password`.
- Access JWT claims: `sub` (user id), `role`, `email`; TTL `ACCESS_TOKEN_TTL` (default 15m), secret `JWT_SECRET` (min 32 chars).
- Refresh token: 48 random bytes base64url; only its sha256 is stored in `refresh_tokens`. `/refresh` rotates: revokes the old row, issues a new one. Revoked/expired/inactive-user -> 401.
- Cookie: name `refresh_token`, path `/api/v1/auth`, httpOnly, sameSite lax, `secure` only when `NODE_ENV=production`, maxAge `REFRESH_TOKEN_TTL_DAYS` (default 30).
- `app.authenticate` = `jwtVerify`; `app.requireRole(roles)` = verify + role check (403). Failures use `AppError` shape `{error:{code,message}}`.
- Passwords: scrypt (N=16384, r=8, p=1, 64-byte key, 16-byte salt) in `backend/src/lib/password.ts`; login checks `user.status === "active"`.
- Global rate limit 300/min (`@fastify/rate-limit`); CORS origins from `CORS_ORIGIN`.

### Password lifecycle (Phase 03, 24-11-26)

- **Policy:** `backend/src/lib/password.ts` `PASSWORD_MIN_LENGTH = 10`, `passwordSchema` is 10-128 characters, length only. Used by `POST /users`, change-password, reset, and set-password. `changePasswordSchema` rejects new == current; `resetPasswordSchema` is `.strict()` (only `newPassword`).
- **`POST /auth/change-password`** (authenticated): verifies the current password (wrong -> `400 INVALID_CURRENT_PASSWORD`, deliberately not 401 so the client does not refresh-loop and sign out), then one transaction (hash update + revoke all the user's refresh tokens), then `issueSession` (new rotated cookie for the calling device) and a `user.password_changed` activity row. Returns `{ success: true }`.
- **`POST /users/:id/reset-password`** (admin only): self-reset 400 (admin uses change-password), unknown id 404, transaction (update + revoke), `user.password_reset` activity, returns `{ id, success: true }`, never echoes the password. Known gap: an admin can reset another admin with no step-up.
- **Revocation helpers** (`backend/src/lib/refresh-tokens.ts`): `refreshCookieOptions(env)` (pure; the one source of cookie flags), `revokeUserRefreshTokens(db, userId)`, `pruneRefreshTokens(db, { userId?, now? })` (deletes expired rows and rows revoked more than `REVOKED_TOKEN_RETENTION_DAYS = 7` days ago). `PATCH /users/:id` revokes on a status away from `active` and, when an admin changes someone else's email while that person is active, inside the same transaction; `DELETE /users/:id` also revokes. Prune runs per user on login/refresh (try/catch) plus an hourly fire-and-forget global sweep on login.
- **Access-token window (known gap):** access JWTs are stateless; after a reset, change, pause, archive, or an admin email change an already-issued access token works until `ACCESS_TOKEN_TTL` (15 min). Only refresh is cut. A paused manager therefore keeps team-write authority (rename, pause) for up to 15 minutes. Backlog: `access-token-revocation_NOTE_24-11-26.md`.

### Account invites (account-invites fix, 25/26-11-26, commit 1940ea6)

- **Status `invited`** (`user_status` enum, migration `0007_windy_grandmaster`): the account has an unusable password hash marker, cannot log in (login requires `active`), and cannot be password-reset (`reset-password` returns 409 for `invited` or an unusable hash). PATCH/DELETE carry D8 status guards so a never-activated account cannot be reactivated without a password.
- **Create:** `POST /users` is open to admin and manager in one transaction. Admin may create any role and may set an optional password; a manager creates only teachers and students on their own team (`managerId` forced), never admin/manager, never a password. No password supplied means `invited` plus an invite token. Imported users (`POST /school/import`) become `invited` with no email.
- **Email changes** (manager-team-edits fix, 26-11-26): `PATCH /users/:id` is one transaction with the target row locked (`lockUserForInvite`), and ownership is read on that locked row. Only an admin (or the user themself) may change an email. An effective change to an ACTIVE person revokes their refresh tokens in the same transaction; an effective change to an INVITED person expires older open invites and issues a new one, mailed after commit (cooldown 0, one mail); an unchanged email is a pure no-op (no revoke, no invite, no activity row); a duplicate email answers 409, including a `Promise.all` race (never 500). Activity gets `user.email_changed` with a name-only summary that never contains an address.
- **Tokens** (`auth_tokens`, `backend/src/lib/tokens.ts`, `lib/invites.ts`): single-use, 72 h, sha256-only storage (the plaintext token exists only in the email/link), purpose CHECK. `POST /users/:id/invite` resends: row lock, 30 s cooldown (`INVITE_RESEND_COOLDOWN_SECONDS`), the old token is invalidated, managers resend only for their own team.
- **`POST /auth/set-password`** (public, IP-limited): finds the token's user, locks the user row, then consumes the token (user-before-token lock order, same as resend/PATCH/DELETE), activates `WHERE status='invited'`, revokes refresh tokens, and answers every miss with one generic 400. The frontend reads the token from the URL fragment (`#`), never a query parameter (`frontend/app/lib/auth/invite-hash.ts`, `SetPasswordScreen`).
- **Link exposure:** only an admin ever receives a copyable link in the API response; managers never, in any mode (the response `mode` field tells the UI whether mail was sent). Demo mode is untouched.
- **Mailer** (`backend/src/lib/mailer.ts`, `lib/invite-email.ts`, `app.mailer`): nodemailer 10.6.1. Modes via `MAIL_MAILER`: `smtp`, `log`, `array`. No mail config: non-production falls back to log; production refuses to start unless `MAIL_MAILER=smtp` with host, from address, `APP_URL`, and encryption set. `MAIL_USERNAME` and `MAIL_PASSWORD` must be set together; plaintext SMTP defaults to port 25. smtp is refused under `NODE_ENV=test`. Never log tokens, links, mail bodies, or `MAIL_PASSWORD`.
- Env names: see `all-context.md` Environment section. Real SMTP delivery was verified on 26-11-26 (Gmail, port 587 with `tls`; one invite arrived, the link opened the set-password screen, sign-in worked). The backend example env file documents `APP_URL`, `INVITE_RESEND_COOLDOWN_SECONDS` and the `MAIL_*` placeholders.

### Auth rate limits and production guards

- Named limits: `/auth/login` keyed ip+email hash, `/auth/refresh` ip+cookie hash, `/auth/change-password` ip+`user.sub`; `max` is `AUTH_RATE_LIMIT_MAX` (default 30/min, `hook: "preHandler"`). A per-IP ceiling (`RATE_LIMIT_MAX`/min) runs first in each route via `app.createRateLimit`. Key generators are total (never throw; user-controlled parts capped and hashed).
- Test overrides: smoke (`backend/scripts/smoke.ts` `loadEnv`) and Playwright's backend env set `AUTH_RATE_LIMIT_MAX=100000`; any new env consumer in a test harness must too, or login volume hits 429.
- **Per-actor invite budget** (`backend/src/lib/invite-budget.ts`, `INVITE_SEND_MAX_PER_HOUR`, default 20/hour): one shared in-memory `app.createRateLimit` bucket keyed `invite:{user.sub}`, consumed **only when an invite is actually issued**. It covers all three mail vectors — `POST /users` (no password), `POST /users/:id/invite`, and `PATCH /users/:id` when an admin changes an invited person's email — so mixing them cannot bypass it. The 21st call answers `429 RATE_LIMITED` and its transaction rolls back (no user, token, email change or activity row). The bucket resets on restart and is per process (single API container in v1); smoke and Playwright set `INVITE_SEND_MAX_PER_HOUR=100000`. The 30 s per-recipient resend cooldown still applies independently.
- `envSchema.superRefine` (`backend/src/config/env.ts`) rejects empty, `*`, or non-http(s) `CORS_ORIGIN` when `NODE_ENV=production`; the `Secure` cookie flag also depends on `NODE_ENV=production`. No production cap exists on the limiter env values. Other open items: `trustProxy: true` is unconditional, limiter store is per-process. `sameSite: lax` requires the browser to stay on the web origin; `frontend/next.config.ts` proxies `/api/v1/*` to the backend so the cookie is first-party in every supported topology (the old direct `frontend.vercel.app -> backend.vercel.app` call could not refresh and signed users out after ~15 minutes). Backlog: `trust-proxy-and-limiter-store_NOTE_24-11-26.md`, `auth-rate-limit-config_NOTE_24-11-26.md` (in `process/features/launch-readiness/backlog/`).

## Frontend

- `frontend/next.config.ts`: rewrites `/api/v1/*` to `API_PROXY_TARGET` (falls back to `NEXT_PUBLIC_API_URL`). The browser only calls the web origin, so the refresh cookie is first-party (`SameSite=Lax`); a direct cross-site API call cannot send the cookie and used to sign users out after the 15-minute access token expired. In Compose the target is the internal `http://api:4000/api/v1`; on Vercel it is the deployed backend URL.
- `frontend/app/lib/api/client.ts`: `API_BASE_URL` is the relative `/api/v1`. `request()` adds the Bearer token, `credentials: include`, and a single-flight refresh on 401. `refreshSession()` returns `refreshed | unavailable | rejected`: network/5xx/429 answers are retried with backoff and never sign the user out; only a definitive 401/403 (after one short retry that covers a second tab rotating the shared cookie) ends the session. Base URL `NEXT_PUBLIC_API_URL` (default `http://localhost:4000/api/v1`) is the server-side proxy target, not a browser URL.
- `frontend/app/lib/auth/session.ts`: external session store (`idle|loading|authenticated|anonymous`), `restoreSession()` from the refresh cookie, `signIn`, `signOut`. No token in localStorage. A non-secret `lumina-session-user` hint keeps the workspace rendered while a transient refresh retry is pending, so a backend cold start or brief outage does not stop lesson reminders; the hint is cleared on sign-out or a server-rejected session.

## Gotchas

- Cross-origin dev needs `CORS_ORIGIN` to include the Next origin and cookies path-scoped to `/api/v1/auth`.
- Real passwords for seeded accounts: `Password123!` (see `database/seed-and-reset.md`).
- Accounts created by an admin/manager no longer share a default password; they are `invited` and set their own through an emailed link (see "Account invites" above). Self-registration is closed (`POST /auth/register` always `403`); accounts created through it before 26-11-26 remain active, untracked by any manager (no `managerId`, no enrollment) and are a known gap. Open follow-ups in `process/features/launch-readiness/backlog/`: per-sender invite limit, first-admin bootstrap for production.
- Frontend: `changePassword()` in `frontend/app/lib/api/auth.ts`; `PasswordChangeCard` (shared component) is mounted in the admin, manager, teacher, and student Settings screens and renders a static "Demo mode" explainer in demo mode (no form, no API call). `ResetPasswordModal` (`PeopleForms.tsx`) is admin-only and `!isDemoMode()`.
