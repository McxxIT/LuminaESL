"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";
import Icon from "../Icon";
import StudentModal from "../student/StudentModal";
import Spinner from "../shared/Spinner";
import type { CancelLessonRequestInput } from "./useTeacherWorkspace";
import type { ServiceCall } from "../../lib/school/services";
import { slotStartDate } from "../../lib/scheduling";
import { ON_THE_SPOT_CANCELLATION_POINTS } from "../../lib/teacherPerformance";
import { useSchool } from "../../lib/hooks/useSchool";
import { performanceRules } from "../../lib/school";
import type { TeacherLesson, TeacherLessonAttachment } from "../../lib/types";

type CancelRequestModalProps = {
  lesson: TeacherLesson;
  onSubmit: (id: string, input: CancelLessonRequestInput) => ServiceCall<unknown>;
  onClose: () => void;
  onNotice: (message: string) => void;
};

/**
 * Lesson cancellation request (comment of at least 10 characters plus a required image/PDF),
 * shared by the Lessons page and the Booking slots inspector. Mount it only while a target exists
 * and key it by lesson id so the form resets on every open.
 */
export default function TeacherCancelRequestModal({ lesson, onSubmit, onClose, onNotice }: CancelRequestModalProps) {
  const onTheSpotHours = useSchool(performanceRules).onTheSpotHours;
  const [cancelIsOnTheSpot] = useState(() => slotStartDate(lesson.date, lesson.time).getTime() - Date.now() < onTheSpotHours * 3_600_000);
  const [cancelReason, setCancelReason] = useState("Schedule conflict");
  const [cancelComment, setCancelComment] = useState("");
  const [cancelAttachment, setCancelAttachment] = useState<TeacherLessonAttachment | undefined>();
  const [busy, setBusy] = useState(false);
  const cancelTarget = lesson;

  function handleCancelAttachment(file: File | undefined) {
    if (!file) {
      setCancelAttachment(undefined);
      return;
    }
    if (!file.type.startsWith("image/") && file.type !== "application/pdf") {
      onNotice("Attach an image or PDF as supporting evidence.");
      return;
    }
    if (file.size > 1_500_000) {
      onNotice("Attachment must be 1.5 MB or smaller.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCancelAttachment({ name: file.name, type: file.type, dataUrl: reader.result });
      }
    };
    reader.onerror = () => onNotice("Could not read that attachment. Try another file.");
    reader.readAsDataURL(file);
  }

  async function submitCancel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const comment = cancelComment.trim();
    if (comment.length < 10) {
      onNotice("Add a short comment explaining why this lesson needs to be cancelled.");
      return;
    }
    if (!cancelAttachment) {
      onNotice("Attach an image or PDF as supporting evidence for the cancellation.");
      return;
    }
    setBusy(true);
    try {
      const result = await onSubmit(cancelTarget.id, { reason: cancelReason.trim(), comment, attachment: cancelAttachment });
      if (!result.ok) {
        onNotice(result.error);
        return;
      }
      onClose();
      onNotice("Cancellation request sent to your manager for approval.");
    } finally {
      setBusy(false);
    }
  }

  return <StudentModal eyebrow="CANCELLATION REQUEST" title={`Request cancellation of ${cancelTarget.title}?`} description="Your manager needs to approve this before the lesson is cancelled." onClose={onClose}
      footer={<><button type="button" className="cancel-button" onClick={onClose} disabled={busy}>Keep lesson</button><button type="submit" form="teacher-cancel-form" className="danger-button" disabled={cancelComment.trim().length < 10 || !cancelAttachment || busy} aria-busy={busy || undefined}>{busy ? <><Spinner />Sending…</> : "Send request"}</button></>}>
      <form id="teacher-cancel-form" className="student-form-grid" onSubmit={submitCancel}>
        {cancelIsOnTheSpot && <div className="lesson-callout warning full-field"><Icon name="clock" size={16} /><div><strong>On-the-spot cancellation</strong><p>This lesson starts in less than {onTheSpotHours} hours. If your manager approves it, {Math.abs(ON_THE_SPOT_CANCELLATION_POINTS)} points come off your performance score.</p></div></div>}
        <label>Reason<select value={cancelReason} onChange={(event) => setCancelReason(event.target.value)}><option>Schedule conflict</option><option>Student requested a change</option><option>Teacher unavailable</option><option>Technical issue</option><option>Other</option></select></label>
        <p className="teacher-cancel-privacy-note full-field">The reason you pick is shown to the student and family once the school decides. Your comment stays with the school.</p>
        <label className="full-field">Comment<textarea rows={3} value={cancelComment} onChange={(event) => setCancelComment(event.target.value)} placeholder="Explain what happened and why this lesson cannot go ahead. At least 10 characters." required minLength={10} autoFocus /></label>
        <label className="full-field">Supporting attachment (image or PDF)<input type="file" accept="image/*,application/pdf" onChange={(event) => handleCancelAttachment(event.target.files?.[0])} /></label>
        {cancelAttachment && <div className="booking-summary full-field">
          {cancelAttachment.dataUrl && cancelAttachment.type.startsWith("image/")
            ? <Image src={cancelAttachment.dataUrl} alt={cancelAttachment.name} width={40} height={40} unoptimized style={{ objectFit: "cover", borderRadius: 6 }} />
            : <Icon name="file" size={16} />}
          <span>{cancelAttachment.name}</span>
          <button type="button" className="icon-text-button" onClick={() => setCancelAttachment(undefined)}><Icon name="x" size={14} /> Remove</button>
        </div>}
        <div className="lesson-callout warning full-field"><Icon name="clock" size={16} /><div><strong>Manager approval required</strong><p>The lesson stays scheduled until your manager approves the request. You can withdraw it any time before then.</p></div></div>
      </form>
    </StudentModal>;
}
