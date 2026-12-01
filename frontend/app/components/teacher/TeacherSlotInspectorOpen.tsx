"use client";

import { useState, type FormEvent } from "react";
import Icon from "../Icon";
import AsyncButton from "../shared/AsyncButton";
import Spinner from "../shared/Spinner";
import type { InspectorActions } from "./TeacherSlotInspector";
import { formatTimestamp, isSlotInPast } from "../../lib/scheduling";
import { formatLessonDate } from "../../lib/student";
import type { WeekCell } from "../../lib/teacherWeek";

type OpenProps = InspectorActions & { cell: WeekCell; now: Date };

/** Inspector body for a slot without a lesson: open, shift off (closed) or pending closure. */
export default function TeacherSlotInspectorOpen({ cell, now, onOpenSlot, onRequestSlotClosure, onCancelSlotClosureRequest, onNotice }: OpenProps) {
  const [closing, setClosing] = useState(false);
  const [reason, setReason] = useState("");
  const [requesting, setRequesting] = useState(false);
  const past = cell.past;
  const approved = cell.status === "closed" && cell.closure?.status === "approved";

  async function openSlot() {
    if (isSlotInPast(cell.date, cell.time, now)) {
      onNotice("This slot is in the past and can no longer be opened for booking.");
      return;
    }
    const result = await onOpenSlot(cell.date, cell.time);
    onNotice(result.ok ? `${cell.time}–${cell.endTime} opened for bookings. No approval needed.` : result.error);
  }

  async function submitClosure(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (requesting) return;
    const trimmed = reason.trim();
    if (trimmed.length < 3) {
      onNotice("Add a short reason for closing this slot.");
      return;
    }
    setRequesting(true);
    try {
      const result = await onRequestSlotClosure(cell.date, cell.time, trimmed);
      if (!result.ok) {
        onNotice(result.error);
        return;
      }
      setClosing(false);
      setReason("");
      onNotice(`Closure request for ${formatLessonDate(cell.date)} ${cell.time}–${cell.endTime} sent to your manager.`);
    } finally {
      setRequesting(false);
    }
  }

  async function withdraw() {
    const result = await onCancelSlotClosureRequest(cell.date, cell.time);
    onNotice(result.ok ? `${cell.time}–${cell.endTime} closure request withdrawn. The slot is open for booking again.` : result.error);
  }

  return <div className="teacher-week-inspector-body">
    {cell.status === "open" && !cell.rejected && <div className="lesson-callout"><Icon name="check" size={16} /><div><strong>Open for booking</strong><p>Students can book this 25-minute slot. Nothing booked yet.</p></div></div>}
    {cell.rejected && <div className="lesson-callout warning"><Icon name="x" size={16} /><div><strong>Declined by {cell.closure?.reviewedBy ?? "manager"}</strong><p>{cell.closure?.reviewNote ?? cell.closure?.reason ?? "Your manager did not approve this closure."}</p></div></div>}
    {cell.status === "closed" && (approved
      ? <div className="lesson-callout" data-testid="inspector-closure-approved"><Icon name="lock" size={16} /><div>
        <strong>Closed — approved by {cell.closure?.reviewedBy ?? "manager"}</strong>
        <p data-testid="inspector-closure-reason">{cell.closure?.reason || "No reason provided"}</p>
        {cell.closure?.reviewedAt && <small>Approved {formatTimestamp(cell.closure.reviewedAt)}</small>}
      </div></div>
      : <div className="lesson-callout"><Icon name="lock" size={16} /><div>
        <strong>Shift off</strong>
        <p>This slot is closed until you open it.</p>
      </div></div>)}
    {cell.status === "pending" && <div className="lesson-callout warning"><Icon name="clock" size={16} /><div>
      <strong>Closure awaiting manager approval</strong>
      <p>{cell.closure?.reason ?? "No reason provided"}{cell.closure?.requestedAt ? ` · ${formatTimestamp(cell.closure.requestedAt)}` : ""}</p>
    </div></div>}

    {past && cell.status !== "pending" && <p className="teacher-week-hint" data-testid="inspector-past-note">This slot is in the past and can no longer be opened for booking.</p>}

    <div className="teacher-week-actions">
      {!past && cell.status === "closed" && <AsyncButton className="primary-button compact-button" pendingLabel="Opening…" onAction={openSlot}><Icon name="check" size={14} /> Open slot</AsyncButton>}
      {!past && cell.status === "open" && !closing && <button type="button" className="secondary-button compact-button" onClick={() => setClosing(true)}><Icon name="lock" size={14} /> Request closure</button>}
      {cell.status === "pending" && <AsyncButton className="secondary-button compact-button" pendingLabel="Withdrawing…" onAction={withdraw}><Icon name="x" size={14} /> Withdraw</AsyncButton>}
    </div>

    {closing && !past && cell.status === "open" && <form className="teacher-week-form" onSubmit={submitClosure}>
      <label>Reason for closing this slot<textarea aria-label="Closure reason" rows={3} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="e.g. Medical appointment (at least 3 characters)" autoFocus /></label>
      <small className="teacher-week-hint">Your manager must approve this request before the slot is closed.</small>
      <div className="teacher-week-actions">
        <button type="button" className="cancel-button" onClick={() => setClosing(false)} disabled={requesting}>Keep slot open</button>
        <button type="submit" className="primary-button compact-button" disabled={reason.trim().length < 3 || requesting} aria-busy={requesting || undefined}>{requesting ? <><Spinner />Sending…</> : <><Icon name="lock" size={14} /> Send for approval</>}</button>
      </div>
    </form>}
  </div>;
}
