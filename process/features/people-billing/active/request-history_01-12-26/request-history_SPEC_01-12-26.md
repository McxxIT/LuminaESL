---
name: spec:request-history
description: "Resolved (approved/rejected) requests stay visible with an Approved/Rejected note for admin, manager, teacher and student roles"
date: 01-12-26
feature: people-billing
---

# Request History - SPEC (01-12-26)

## Summary

Today, when a manager or admin approves or rejects a request (a teacher's lesson cancellation or slot closure), it disappears from the Approvals screen and nobody on the staff side can see what was decided. This change keeps every decided request visible, marked clearly as Approved or Rejected, showing who decided, when, and any note. Managers and admins see it in a "Recently resolved" section under the pending list and get a bell entry for each decision. Teachers keep what they have and also see who decided. Students (and parents through the student account) can see the outcome of cancellations of their own lessons. Records are kept forever.

## User Stories / Jobs To Be Done

- As a manager, I want an approved or rejected request to stay on my Approvals screen with a clear Approved/Rejected badge, so that I can confirm what I decided and answer "did you approve that?" later.
- As an admin, I want to see every decided request across all managers, with who decided and when, so that I can audit decisions without opening the activity log.
- As a manager or admin, I want a bell entry when a request is decided, so that a decision made by a colleague does not go unnoticed.
- As a teacher, I want to see who approved or declined my cancellation or closure and their note, so that I know the outcome and who to ask.
- As a student (or parent using the student account), I want to see that my lesson cancellation was approved or rejected, the school's note and the teacher's reason, so that I am not left guessing about my lesson and credit.
- As a reviewer, when a decided request refers to a lesson that no longer exists, I still want the history entry to show, so that history is never silently lost.

## What The User Wants (Behavioral Outcomes)

1. Manager/admin Approvals screen: the pending list stays on top, exactly as today. Below it a "Recently resolved" section lists decided requests, newest decision first, each with an Approved or Rejected badge, the reviewer's name, the decision date and time, and the review note when one exists.
2. Nothing is dropped by age: decided requests are kept forever (no time window).
3. Admin sees all decided requests; a manager sees only those of their own team's teachers.
4. Pending counts and badges (overview badge, manager bell pending count, admin/manager profile counts) keep counting pending requests only. Resolved items never inflate them.
5. Manager and admin bell: each decision appears as an entry (request type, Approved/Rejected, who decided, the note), shown once per request, no duplicates.
6. Teacher: keeps today's outcome display; the approved/declined slot closure on the weekly grid and the Lessons page now also name the reviewer.
7. Student: for a cancellation request on one of their own lessons, the student can find the decision (Approved/Rejected, decision date, the school's review note, and the teacher's cancellation reason) and is notified. The decider is shown only as "your school", never a manager's name. Students never see pending requests, slot-closure requests, other students' requests, attached evidence (no attachment id, no download), the teacher's on-the-spot points, or any reviewer identity.
8. Privacy safeguard (orchestrator recommendation, not a user decision; user may veto at review): because the teacher's reason becomes visible to the student/family once the school decides, the teacher's cancellation-request form states this before they submit.
9. Withdrawn requests are not history (withdrawing deletes the request today; unchanged).
10. Works the same in demo mode and API mode; demo data never appears in API mode.
11. Empty state: when nothing has been resolved yet, the resolved section says so plainly.

## Flow / State Diagram

```
 Teacher files request
        |
        v
   [ PENDING ] ---- teacher withdraws ----> (deleted; no history)
        |
  admin / owning manager reviews
     /          \
    v            v
[APPROVED]    [REJECTED]      <- both kept forever: reviewer, date, note
    |              |
    +------+-------+
           v
  Approvals screen (admin/manager):
     [ Pending list (unchanged) ]
     [ Recently resolved: newest first, badge + reviewer + date + note ]
  Bell (admin/manager): one decision entry per request
  Teacher: outcome + reviewer name + note (lessons page, weekly grid, bell 7 days as today)
  Student (resolved cancellations on own lessons only): outcome + date + school note
                                      + teacher reason + "your school" + notification
```

## Acceptance Criteria (Testable Outcomes)

Tier A: Staff history

- AC1. After a manager approves or rejects a request, it leaves the pending list and appears in "Recently resolved" with the correct Approved/Rejected badge, reviewer name, decision date/time and note.
  proven by: extended cancellation-refund e2e (approve, then assert resolved row) + demo regression resolved-section test. strategy: Fully-Automated
- AC2. Resolved items are ordered newest decision first; the pending list order and content are unchanged.
  proven by: frontend unit test on the resolved-list selector + e2e ordering check across two decisions. strategy: Fully-Automated
- AC3. There is no time cutoff: a request decided long ago (for example a year ago) still appears.
  proven by: frontend unit test with an old decision date. strategy: Fully-Automated
- AC4. Admin sees all resolved requests; a manager sees only their own team's. A manager never sees another team's resolved request.
  proven by: smoke `requests` domain scope checks on the bootstrap payload (cross-team manager) + unit selector test. strategy: Fully-Automated
- AC5. Pending counts and badges (overview, bell pending count, profile and admin-managers counts) are unchanged by resolved items.
  proven by: frontend unit tests on pending-count selectors + e2e badge assertion after approval. strategy: Fully-Automated
- AC6. A resolved cancellation whose lesson was deleted, and a resolved item with no note or no reviewer name, still renders without error and without blank or broken text.
  proven by: frontend unit render/selector tests with missing lesson and note; smoke check that the row survives lesson deletion. strategy: Fully-Automated
- AC7. Empty state: the resolved section shows a plain "nothing resolved yet" message.
  proven by: demo regression test on a fresh store. strategy: Fully-Automated

Tier B: Bell and teacher

- AC8. Admin and manager bells show one decision entry per decided request (scoped like AC4), with no duplicates and no change to the pending entries.
  proven by: frontend unit tests on notification derivation + notifications e2e. strategy: Fully-Automated
- AC9. The teacher-side approved/declined slot closure and cancellation outcome show the reviewer's name and note; existing teacher outcome display is unchanged.
  proven by: teacher-weekly-schedule e2e (API + demo) + frontend unit test. strategy: Fully-Automated

Tier C: Students (privacy and scope)

- AC10. A student can see the decision for a resolved cancellation request on their own lesson: Approved/Rejected, decision date, the school's review note and the teacher's cancellation reason, with the decider shown only as "your school"; the student is notified.
  proven by: new student e2e (API + demo): teacher files with a reason, manager decides with a note, student sees outcome, note, reason and bell entry. strategy: Fully-Automated
- AC11. At the API response level, the student role receives the teacher's cancellation reason ONLY for resolved cancellation requests on the student's own lessons, and never receives: any pending request, any slot-closure request, any request on another student's lesson, any attachment id or evidence download access, or the teacher's on-the-spot points.
  proven by: smoke `requests` domain response-shape assertions per role (student, other student) + backend vitest on the role filtering; evidence download by a student is 403. strategy: Fully-Automated
- AC12. Students never receive reviewer identity (user id, name, email) in any response or screen; only "your school" is shown.
  proven by: smoke shape assertions (no reviewer id or name in student payloads) + e2e text assertion. strategy: Fully-Automated
- AC13. A pending cancellation request never appears to the student (no row, no bell entry, no lesson marker) until it is decided.
  proven by: smoke shape assertion on a pending request + e2e negative check before and after the decision. strategy: Fully-Automated
- AC14. Privacy notice: the teacher's cancellation-request form states that the reason will be shown to the student/family once the school decides; the text is visible on the form in both the Lessons page and the weekly-schedule inspector (the shared cancel-request dialog). (Orchestrator-recommended safeguard; see Open Question 1.)
  proven by: teacher e2e (API + demo) asserting the notice text on both entry points + frontend unit test. strategy: Fully-Automated

Tier D: Cross-cutting

- AC15. Demo mode (local store) and API mode behave identically for AC1-AC10 and AC14; demo data never appears in API mode.
  proven by: frontend vitest (local services) + parity e2e in both modes + existing no-demo-seed spec. strategy: Fully-Automated
- AC16. Approval rules are unchanged: only admin or the owning manager can decide; a manager cannot decide another team's request; approving a cancellation of a completed lesson still fails; credits and refunds are unchanged.
  proven by: existing smoke `requests`/`refunds` domains and cancellation-refund e2e staying green. strategy: Fully-Automated
- AC17. Existing tests keep passing: cancellation-refund e2e (its pending-panel row lookups still find the right rows), smoke (18 domains), backend and frontend vitest suites, full parity e2e, typecheck and lint.
  proven by: `npm run typecheck`, `lint`, both vitest workspaces, `npm run smoke`, `npm run e2e`. strategy: Fully-Automated
- AC18. The resolved section and badges are readable without colour alone (badge has text), keyboard reachable, and usable at 390px width with no horizontal overflow.
  proven by: e2e viewport check at 390px + role/label assertions; visual judgement of layout is an agent-probe residual. strategy: Hybrid
- AC19. A bootstrap payload with many resolved requests still fits the existing browser cache limit on a freshly seeded database (known risk of forever retention; see Constraints).
  proven by: parity e2e on a freshly seeded DB (cache-keys spec). strategy: Hybrid

## Out Of Scope

- Paging, filtering, searching or any time window on resolved requests (forever retention accepted; paging is a future follow-up).
- History of withdrawn requests (withdrawing deletes the row).
- Changing approval rules, who may decide, or credit/refund behavior.
- Editing, reversing or re-opening a decision after it is made, including any re-open policy for approved closures.
- Email or push notifications for decisions.
- Parents as a separate login role.
- Students seeing pending requests, slot-closure requests, attachments/evidence, on-the-spot points or reviewer identity.

## Constraints

- User decisions (binding): resolved section below the unchanged pending list; keep forever; show reviewer name, date/time and note; manager/admin bell entries; students included.
- Auth/scope and privacy surface: manager scoping must hold; students get a strictly narrowed view (resolved cancellations on own lessons only: outcome, date, school note, teacher reason; decider shown as "your school"). Security proof must be at the API response level, not only the UI.
- Demo/API parity required; demo mode stays default; demo data must not leak into API mode (care area 1).
- Pending-only consumers (bell pending count, overview badge, profile and admin-managers counts) must stay pending-only.
- Existing specs must keep passing, notably cancellation-refund e2e, which locates rows in the pending panel.
- Unbounded growth risk: the bootstrap payload already approaches the browser storage limit on a large dev DB; forever retention will make it larger. Recorded as a risk and a future paging follow-up, not a requirement change.
- Teacher closure records currently carry only a reviewer id; showing the reviewer name there needs the name to be available to the teacher role.
- Credits wording, not hours; plain-language UI text.

## Open Questions

1. (Owner: user, default stated) Requests created before release were written without the privacy notice (AC14). Show their teacher reasons to students anyway? Default: yes (the user chose to show reasons). The user may also veto the recommended notice itself (AC14).
2. (Owner: next-phase INNOVATE) Where on the student side the decision is shown (lesson card, bell, or both). Only the outcome is fixed here (AC10).

Resolved by the user on 01-12-26: pending requests hidden from students; decider shown as "your school"; teacher's reason is shown to students.

## Background / Research Findings

- Request model: types slot-closure and lesson-cancellation; statuses pending/approved/rejected; it already stores requester, reviewer, review time and note. Withdraw deletes the row. A lesson link becomes empty if the lesson is deleted.
- Bootstrap already returns requests scoped by role (admin all, manager own teachers', teacher own, student none). Reviewer names are already resolved for staff.
- Requests disappear only because the Approvals screen shows pending requests only; no history view exists. Several other consumers (bell, overview badge, profile, admin managers) intentionally count pending only.
- Teacher side already shows outcome and manager note (Lessons page, bell for 7 days, weekly grid approved/declined closures); the grid cannot name the approver today.
- The activity log already records request.approved / request.rejected.
- Demo and API paths both keep the decided row; parity is required.
- Test grounding: parity e2e (cancellation-refund, notifications, teacher-weekly-schedule), smoke domains requests/refunds/notifications, frontend vitest (approvals, notifications, permissions), backend vitest.
- Decisions 1-3 on student scope were made by the user on 01-12-26: (1) resolved only, students see nothing until the school decides; (2) decider shown as "your school", never a manager name; (3) teacher's cancellation reason is also shown, but never the attachment, on-the-spot points, slot-closure requests, other students' requests, pending requests or reviewer identity.
- The privacy notice on the teacher form (AC14) is an orchestrator recommendation, not a user decision.
- User's words: "after you approve a request, don't make that request disappear - just a note that you approved or disapproved the request."
