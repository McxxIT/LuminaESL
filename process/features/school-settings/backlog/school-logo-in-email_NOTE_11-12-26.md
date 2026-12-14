---
status: done-with-gap
item: School logo in invite and reset emails
reason: Needs an absolute public asset URL or inline attachment support in the mailer.
---

# School logo in emails — deferred

**Date:** 11-12-26
**Phase:** 04 — School branding
**Related plan:** `phase-04-school-branding_PLAN_11-12-26.md` (Step D4)

## What was deferred

Invite and password-reset emails carry the saved **school name** but not the school **logo**.
The logo renders in the app shell, the sign-in screens, and the page title only.

## Why

1. Email clients need an absolute, publicly reachable image URL. In local/private storage the
   logo is served by the relative API route `/api/v1/branding/logo`, which has no origin inside
   an email client.
2. Embedding the bytes as a `cid:` attachment would mean adding an attachment API to the mailer
   abstraction and to every builder, which is a wider change than this phase.
3. Hotlinking the Supabase public bucket URL would work only for deployments with a public
   avatars bucket, so the templates would render differently per environment.

## What real support needs

1. Add an absolute public base URL helper (`APP_URL`-based) that the branding URL helper can use
   for email rendering, or a stable signed URL with a long TTL.
2. Extend `RenderedEmail` with optional inline attachments (or an `html` + `attachments` shape)
   and map that per mailer (`log`, `array`, SMTP).
3. Add the logo to `renderInviteEmail` / `renderPasswordResetEmail` with `alt` text from the
   school name, plus a text-part fallback link.
4. Keep the logo optional: no logo must render exactly like today.
5. Tests: assert the absolute URL, the inline attachment (or fallback), and that hostile names
   are still escaped.

## Re-entry point

After Phase 05 (email notifications) lands the CLI job + cron route, because both touch the
mailer plumbing.
