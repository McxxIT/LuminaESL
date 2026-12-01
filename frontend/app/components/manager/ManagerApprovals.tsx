"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";

import Icon from "../Icon";
import Modal from "../shared/Modal";
import AsyncButton from "../shared/AsyncButton";
import Spinner from "../shared/Spinner";
import { formatTimestamp, slotEnd } from "../../lib/scheduling";
import { formatLessonDate } from "../../lib/student";
import type { SchoolUser } from "../../lib/school";
import { downloadAttachmentFile, useAttachmentObjectUrl } from "../../lib/school/attachment-download";
import type { TeacherLesson, TeacherLessonAttachment, TeacherSlotClosure } from "../../lib/types";
import RequestHistoryPanel from "./RequestHistoryPanel";
import type { useApprovals } from "./useApprovals";

type Decision = "approved" | "rejected";
type ClosureTarget = { closure: TeacherSlotClosure; decision: Decision };
type CancellationTarget = { lesson: TeacherLesson; decision: Decision };

/** Cancellation evidence: inline in demo mode, authenticated download (or preview) in API mode. */
function CancellationAttachment({ attachment, onNotice }: {
  attachment: TeacherLessonAttachment;
  onNotice: (message: string) => void;
}) {
  const apiUrl = useAttachmentObjectUrl(attachment.dataUrl ? undefined : attachment.id);
  const href = attachment.dataUrl ?? apiUrl;
  const isImage = attachment.type.startsWith("image/");

  async function download() {
    try {
      if (!(await downloadAttachmentFile(attachment))) onNotice(`${attachment.name} is not available on this device yet.`);
    } catch {
      onNotice(`Could not download ${attachment.name}. Try again.`);
    }
  }

  return <div className="lesson-detail-section">
    <span className="eyebrow">ATTACHMENT</span>
    {href
      ? <a href={href} target="_blank" rel="noreferrer" download={attachment.name}>
        {isImage
          ? <Image src={href} alt={attachment.name} width={240} height={160} unoptimized style={{ width: 240, height: 160, objectFit: "contain", borderRadius: 8 }} />
          : <><Icon name="file" size={14} /> {attachment.name}</>}
      </a>
      : <AsyncButton className="icon-text-button" pendingLabel="Downloading…" onAction={download}><Icon name="file" size={14} /> {attachment.name}</AsyncButton>}
  </div>;
}

export default function ManagerApprovals({ user, approvals, onNotice }: {
  user: SchoolUser;
  approvals: ReturnType<typeof useApprovals>;
  onNotice: (message: string) => void;
}) {
  const { loaded, closures, cancellations, resolved, reviewClosure, reviewCancellation } = approvals;
  const [closureTarget, setClosureTarget] = useState<ClosureTarget | null>(null);
  const [cancellationTarget, setCancellationTarget] = useState<CancellationTarget | null>(null);
  const [note, setNote] = useState("");
  const [reviewing, setReviewing] = useState(false);

  function openClosure(closure: TeacherSlotClosure, decision: Decision) {
    setNote("");
    setClosureTarget({ closure, decision });
  }

  function openCancellation(lesson: TeacherLesson, decision: Decision) {
    setNote("");
    setCancellationTarget({ lesson, decision });
  }

  async function submitClosure(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!closureTarget || reviewing) return;
    setReviewing(true);
    try {
      const result = await reviewClosure(closureTarget.closure.id, closureTarget.decision, note);
      if (!result.ok) {
        onNotice(result.error);
        return;
      }
      onNotice(closureTarget.decision === "approved" ? "Slot closure approved. The slot is now closed." : "Slot closure declined. The slot stays open for booking.");
      setClosureTarget(null);
    } finally {
      setReviewing(false);
    }
  }

  async function submitCancellation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cancellationTarget || reviewing) return;
    setReviewing(true);
    try {
      const result = await reviewCancellation(cancellationTarget.lesson.id, cancellationTarget.decision, note);
      if (!result.ok) {
        onNotice(result.error);
        return;
      }
      onNotice(cancellationTarget.decision === "approved" ? "Cancellation approved. The lesson is cancelled and the student refunded." : "Cancellation declined. The lesson stays scheduled.");
      setCancellationTarget(null);
    } finally {
      setReviewing(false);
    }
  }

  const total = closures.length + cancellations.length;

  return <div className="role-workspace">
    <section className="page-heading student-page-heading">
      <div>
        <p className="eyebrow">{user.role === "admin" ? "SCHOOL APPROVALS" : "TEAM APPROVALS"}</p>
        <h1>Approvals</h1>
        <p className="subheading">Slot closures and lesson cancellations from {user.role === "admin" ? "every teacher" : "your teachers"} wait here for your decision.</p>
      </div>
      <span className="setting-count manager-heading-count">{loaded ? `${total} pending` : "Loading…"}</span>
    </section>

    <section className="panel admin-closures-panel manager-first-panel">
      <div className="panel-header"><div><h2>Slot closures</h2><p>Approving closes the slot so students can no longer book it.</p></div><span className="setting-count">{closures.length} pending</span></div>
      <div className="admin-closure-list">
        {closures.map((closure) => <article className="admin-closure-row" key={closure.id}>
          <div className="admin-closure-time"><strong>{closure.time}–{slotEnd(closure.time)}</strong><span>{formatLessonDate(closure.date)}</span></div>
          <div className="admin-closure-copy"><strong>{closure.requestedBy ?? "Teacher"} requested a slot closure</strong><span>{closure.reason}</span><small>Requested {formatTimestamp(closure.requestedAt) || "just now"}</small></div>
          <div className="admin-closure-actions">
            <button type="button" className="secondary-button compact-button" onClick={() => openClosure(closure, "approved")}><Icon name="check" size={14} /> Approve</button>
            <button type="button" className="danger-outline-button compact-button" onClick={() => openClosure(closure, "rejected")}><Icon name="x" size={14} /> Decline</button>
          </div>
        </article>)}
        {loaded && closures.length === 0 && <div className="student-empty-inline"><Icon name="check" /><p>No slot closures waiting for review.</p></div>}
      </div>
    </section>

    <section className="panel admin-closures-panel">
      <div className="panel-header"><div><h2>Lesson cancellations</h2><p>Approving cancels the lesson. Late requests cost the teacher performance points.</p></div><span className="setting-count">{cancellations.length} pending</span></div>
      <div className="admin-closure-list">
        {cancellations.map((lesson) => <article className="admin-closure-row" key={lesson.id}>
          <div className="admin-closure-time"><strong>{lesson.time}–{lesson.endTime}</strong><span>{formatLessonDate(lesson.date)}</span></div>
          <div className="admin-closure-copy">
            <strong>{lesson.teacherName} · {lesson.studentName} · {lesson.title}</strong>
            <span>{lesson.cancellation?.reason} · {lesson.cancellation?.comment}</span>
            <small>Requested {formatTimestamp(lesson.cancellation?.requestedAt) || "just now"}{lesson.cancellation?.requestedBy ? ` by ${lesson.cancellation.requestedBy}` : ""}</small>
          </div>
          <div className="admin-closure-actions">
            <button type="button" className="secondary-button compact-button" onClick={() => openCancellation(lesson, "approved")}><Icon name="check" size={14} /> Approve</button>
            <button type="button" className="danger-outline-button compact-button" onClick={() => openCancellation(lesson, "rejected")}><Icon name="x" size={14} /> Decline</button>
          </div>
        </article>)}
        {loaded && cancellations.length === 0 && <div className="student-empty-inline"><Icon name="check" /><p>No lesson cancellations waiting for review.</p></div>}
      </div>
    </section>

    <RequestHistoryPanel rows={resolved} loaded={loaded} />

    {closureTarget && <Modal eyebrow="CLOSURE REVIEW" title={`${closureTarget.decision === "approved" ? "Approve" : "Decline"} closure for ${closureTarget.closure.time}?`} description={`${formatLessonDate(closureTarget.closure.date)} · ${closureTarget.closure.reason}`} onClose={() => setClosureTarget(null)}
      footer={<><button type="button" className="cancel-button" onClick={() => setClosureTarget(null)} disabled={reviewing}>Keep pending</button><button type="submit" form="manager-closure-form" className={closureTarget.decision === "approved" ? "primary-button" : "danger-button"} disabled={reviewing} aria-busy={reviewing || undefined}>{reviewing ? <><Spinner />Saving…</> : closureTarget.decision === "approved" ? "Approve closure" : "Decline closure"}</button></>}>
      <form id="manager-closure-form" onSubmit={submitClosure}>
        <label className="student-field">Note to teacher (optional)<textarea rows={3} value={note} onChange={(event) => setNote(event.target.value)} placeholder={closureTarget.decision === "approved" ? "e.g. Approved, take care." : "e.g. We need this slot covered this week."} /></label>
        <div className={`lesson-callout ${closureTarget.decision === "approved" ? "" : "warning"}`}><Icon name={closureTarget.decision === "approved" ? "check" : "x"} size={16} /><div><strong>{closureTarget.decision === "approved" ? "The slot closes immediately" : "The slot stays open"}</strong><p>{closureTarget.decision === "approved" ? "Students will no longer see this time when booking." : "The teacher keeps the slot and sees your note."}</p></div></div>
      </form>
    </Modal>}

    {cancellationTarget && <Modal eyebrow="CANCELLATION REVIEW" title={`${cancellationTarget.decision === "approved" ? "Approve" : "Decline"} cancellation of ${cancellationTarget.lesson.title}?`} description={`${cancellationTarget.lesson.studentName} · ${formatLessonDate(cancellationTarget.lesson.date)} · ${cancellationTarget.lesson.time}–${cancellationTarget.lesson.endTime}`} onClose={() => setCancellationTarget(null)} size="wide"
      footer={<><button type="button" className="cancel-button" onClick={() => setCancellationTarget(null)} disabled={reviewing}>Keep pending</button><button type="submit" form="manager-cancellation-form" className={cancellationTarget.decision === "approved" ? "primary-button" : "danger-button"} disabled={reviewing} aria-busy={reviewing || undefined}>{reviewing ? <><Spinner />Saving…</> : cancellationTarget.decision === "approved" ? "Approve cancellation" : "Decline cancellation"}</button></>}>
      <form id="manager-cancellation-form" onSubmit={submitCancellation}>
        <div className="lesson-detail-section manager-review-reason"><span className="eyebrow">REASON</span><p><strong>{cancellationTarget.lesson.cancellation?.reason}</strong> · requested by {cancellationTarget.lesson.cancellation?.requestedBy ?? "Teacher"}</p></div>
        <div className="lesson-detail-section"><span className="eyebrow">TEACHER COMMENT</span><p>{cancellationTarget.lesson.cancellation?.comment}</p></div>
        {cancellationTarget.lesson.cancellation?.attachment && <CancellationAttachment attachment={cancellationTarget.lesson.cancellation.attachment} onNotice={onNotice} />}
        <label className="student-field">Note (shown to the teacher and the student)<textarea rows={3} value={note} onChange={(event) => setNote(event.target.value)} placeholder={cancellationTarget.decision === "approved" ? "e.g. Approved. We will rebook the student." : "e.g. Please keep this lesson; we cannot cover it."} /></label>
        <div className={`lesson-callout ${cancellationTarget.decision === "approved" ? "" : "warning"}`}><Icon name={cancellationTarget.decision === "approved" ? "check" : "x"} size={16} /><div><strong>{cancellationTarget.decision === "approved" ? "The lesson will be cancelled" : "The lesson stays scheduled"}</strong><p>{cancellationTarget.decision === "approved" ? "The teacher and student both see it as cancelled." : "The teacher sees your note and keeps the lesson."}</p></div></div>
      </form>
    </Modal>}
  </div>;
}
