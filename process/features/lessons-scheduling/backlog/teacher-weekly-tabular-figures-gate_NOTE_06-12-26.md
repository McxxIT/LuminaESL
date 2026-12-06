---
name: note:teacher-weekly-tabular-figures-gate
description: "Backlog: add an automated gate for SPEC AC20 (tabular figures) on the teacher weekly grid; currently Agent-Probe screenshot judgement only"
date: 06-12-26
feature: lessons-scheduling
---

# Teacher weekly schedule — automated tabular-figures gate (SPEC AC20)

status: OPEN — non-blocking, purely typographic residual found at UPDATE PROCESS closeout (06-12-26)
reason: SPEC AC20 ("times and counts use aligned (tabular) figures in the grid, headers and inspector") is
designated Agent-Probe-only in the frozen SPEC. The implementation sets `font-variant-numeric: tabular-nums`
in `globals.css`, but no automated test asserts the computed style, so the criterion is scored **unmet** at
closeout.
item: carved out of `process/features/lessons-scheduling/completed/teacher-weekly-schedule_01-12-26/`
priority: LOW (visual polish only; no functional behavior depends on it)

## Gap

- Closeout SPEC Achievement scored AC20 unmet because its only coverage is an agent-probe screenshot review.
- No jsdom/component runner exists, so a computed-style assertion is easiest in Playwright.

## Fix options

- Add a Playwright assertion that reads `getComputedStyle` of a time cell, a day-count header and an inspector
  time element and asserts `fontVariantNumeric === "tabular-nums"` (API and demo specs).
- Or add the same assertion to the existing `teacher-weekly-schedule` specs rather than a new spec.

## Gate when implemented

- The new assertion passes in both the API and demo `teacher-weekly-schedule` specs.
- Re-score SPEC AC20 as met in a follow-up closeout note; no source change should be needed.
