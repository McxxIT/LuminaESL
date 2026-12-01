---
name: note:teacher-prep-buffer
description: "Backlog: 'Prep Buffer' slot type requested in the teacher weekly-schedule redesign; needs a new persisted concept (schema, migration, endpoint, both service branches)"
date: 01-12-26
feature: lessons-scheduling
---

# Teacher Prep Buffer slot type

status: BLOCKED — deferred by the user on 01-12-26; no scheduled work
reason: The redesign brief asks for a "Prep Buffer" slot look, but no persisted concept exists. Slots are only open, pending, closed or booked, derived from `teacher_slot_closures`/openings and lessons.
item: carved out of `process/features/lessons-scheduling/active/teacher-weekly-schedule_01-12-26/` (SPEC Out Of Scope)
priority: LOW. In the redesign, "Shift Off" maps to the existing closed status with a lock icon.

## Gap

- No table, column or status represents a teacher-reserved preparation block that students cannot book but that is not a manager-approved closure.
- A real Prep Buffer needs, at minimum:
  - schema + Drizzle migration (new table or a `kind` on the opening/closure records) and backend `schema.ts` sync
  - a teacher-callable endpoint to create/remove a buffer, scoped to the teacher (manager visibility via `managerOwnsTeacher`)
  - bootstrap collection key addition and `SCHOOL_SCHEMA_VERSION` bump kept in sync with `frontend/app/lib/school/types.ts` (backend contract test)
  - both frontend service branches (local demo with `updateSchool` + API call in `school/api`)
  - booking/availability rules: buffers must exclude the slot from student booking and `findNextOpenSlot`
  - rendering in the weekly grid and inspector (new `kind`)

## Fix options

- **New `teacher_slot_buffers` table**: explicit and simple; needs its own endpoint and bootstrap key.
- **Add `kind` to openings** ("available" | "buffer"): fewer tables, but changes the semantics of `openingForSlot` in the shared `scheduling.ts` used by every role.
- **Treat as an instant teacher-initiated closure with no approval**: cheapest, but conflicts with the manager-approved closure rule the user chose to keep.

## Gate when implemented

- Drizzle migration generated and applied on a local DB; `npm run test --workspace @lumina/backend` including the contract test.
- Booking race/credit gates unchanged: `npm run e2e` (`booking.spec.ts`, `credit-concurrency.spec.ts`).
- New Playwright scenarios for create/remove buffer in API and demo suites; student cannot book a buffered slot.
