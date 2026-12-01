---
name: backlog:resolved-requests-paging
description: "Future follow-up: page or slim resolved requests, because forever retention grows the unpaged staff bootstrap and DOM"
date: 01-12-26
feature: people-billing
---

# Resolved requests paging - backlog note (01-12-26)

Origin: `request-history_PLAN_01-12-26.md` (forever retention, user decision).

## Problem

Decided requests are kept forever and shown unpaged. Staff `requests` in `/school/bootstrap` includes every resolved row (full shape: comment, attachment id, notes), and the Approvals "Recently resolved" panel renders all of them in the DOM. The bootstrap payload already sits near the browser storage limit on a large dev DB; forever retention only grows it. A graceful fallback exists: `frontend/app/lib/school/adapter.ts:32` catches a quota error on `localStorage.setItem` and keeps the data in memory for the session (a warning is logged), so nothing breaks, but offline cache is lost.

## Future work (not part of request-history)

- Server-side paging for resolved requests (cursor on `reviewedAt desc`), loaded on demand by the panel instead of bootstrap.
- A lighter staff shape for resolved rows in bootstrap (drop comment/attachment id, or send only the last N days plus a count).
- UI: "Load older" control, optional filters (type, status, teacher, date range) and search.
- Re-measure payload size on a seeded DB with many resolved rows; consider a bootstrap size budget test.
- Student `lessonDecisions` is naturally bounded per student; revisit only if a student accumulates very many.

## Trigger to schedule

Bootstrap size warning in the console on production-sized data, `cache-keys` e2e failing on a fresh seed, or the resolved panel feeling slow.
