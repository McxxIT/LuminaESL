---
name: note:legacy-self-registered-accounts
description: "Backlog: accounts created through the removed public self-registration path are unmarked, active, and invisible to managers"
date: 26-11-26
feature: launch-readiness
---

# Legacy self-registered accounts

status: OPEN — accepted residual of `public-self-register-disable` (26-11-26)
item: public self-registration closure
priority: LOW

## Gap

`POST /auth/register` is now a permanent 403, but rows created through it before 26-11-26 still exist:

- `role: student`, `status: active`, a self-chosen password, an empty `student_profiles` row, no `managerId`, no enrollment.
- They can still sign in (the password is real), they do not appear on any manager's team (team scope derives from `managerId`/enrollment), and an admin can see them.
- **No marker distinguishes them** from a legitimate unassigned student, so cleanup needs a heuristic.

Measured on dev `lumina` 26-11-26: 976 users total; the self-registered subset is unknown and was not enumerated (no DB mutation was authorised).

## Options

- Leave them (current decision). Lowest risk; an unmanaged active student can book if the booking rules allow it — verify that assumption before launch.
- Add an `origin`/`source` column and a one-time classification, then review the candidates with the school admin.
- Archive candidates by heuristic (`student` + active + no manager + no enrollment + no activity), with explicit row-level approval and a snapshot first.

## Why it is acceptable for v1

The closure removes the creation path, the accounts are few (self-registration was never advertised in the UI), invisible to managers, and reversible by an admin. Mutating them without evidence of which rows are truly self-registered is riskier than leaving them.

## Verify before launch

Confirm a self-registered-style student with no manager and no enrollment cannot create bookings or consume credits in a way the school would not expect. If they can, promote this note to a pre-launch fix.
