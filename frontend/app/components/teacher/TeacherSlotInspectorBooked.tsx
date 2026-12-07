"use client";

import { useState, type FormEvent } from "react";
import Icon from "../Icon";
import AsyncButton from "../shared/AsyncButton";
import Spinner from "../shared/Spinner";
import TeacherCancelRequestModal from "./TeacherCancelRequestModal";
import type { InspectorActions } from "./TeacherSlotInspector";
import type { CompleteLessonInput } from "./useTeacherWorkspace";
import { downloadAttachmentFile, type DownloadableAttachment } from "../../lib/school/attachment-download";
import { canJoinLesson, hasLessonStarted } from "../../lib/scheduling";
import { initials } from "../../lib/student";
import { classifyRoom, classroomNotice, launchClassroom } from "../../lib/teacherClassroom";
import type { WeekCellKind } from "../../lib/teacherWeek";
import type { TeacherAttendance, TeacherLesson, TeacherStudent } from "../../lib/types";

type BookedProps = InspectorActions & {
  lesson: TeacherLesson;
  kind: WeekCellKind;
  students: TeacherStudent[];
  now: Date;
};

function fileSize(size: number) {
  return size > 1048576 ? `${(size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(size / 1024))} KB`;
}

export default function TeacherSlotInspectorBooked({ lesson, kind, students, now, onCompleteLesson, onRequestLessonCancellation, onWithdrawLessonCancellationRequest, onNotice }: BookedProps) {
  const [completeOpen, setCompleteOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<CompleteLessonInput>({ attendance: "attended", feedback: "", homework: lesson.homework ?? "" });

  const student = lesson.studentId ? students.find((item) => item.id === lesson.studentId) : undefined;
  const room = classifyRoom(lesson.roomCode);
  const joinable = canJoinLesson(lesson, now) && room.type !== "none";
  const completed = lesson.status === "completed";
  const cancellable = lesson.status === "scheduled" && !hasLessonStarted(lesson, now);
  const files: (DownloadableAttachment & { label: string; size: number })[] = [
    ...(lesson.material?.files ?? []).map((file) => ({ ...file, label: file.name })),
    ...(lesson.libraryMaterials ?? []).map((item) => ({ id: item.attachmentId, name: item.fileName, type: item.type, size: item.size, storageKey: item.storageKey ?? "", label: `${item.title} · ${item.category}` })),
  ];
  const joinHint = completed ? "This lesson is completed." : lesson.status === "cancelled" ? "This lesson was cancelled."
    : room.type === "none" ? "No classroom is assigned yet." : !joinable ? "This lesson has ended." : room.type === "link" ? "Opens the classroom link in a new tab." : "Copies the classroom code.";

  async function launch() {
    const outcome = await launchClassroom(room);
    onNotice(classroomNotice(outcome, lesson));
  }

  async function download(file: DownloadableAttachment) {
    try {
      if (await downloadAttachmentFile(file)) onNotice(`Downloaded ${file.name}.`);
      else onNotice(`${file.name} is not available on this device yet.`);
    } catch {
      onNotice(`Could not download ${file.name}. Try again.`);
    }
  }

  async function submitComplete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const result = await onCompleteLesson(lesson.id, form);
      if (!result.ok) {
        onNotice(result.error);
        return;
      }
      setCompleteOpen(false);
      onNotice(form.attendance === "attended" ? `${lesson.title} marked complete.` : `${lesson.title} marked as a no-show.`);
    } finally {
      setSaving(false);
    }
  }

  async function withdrawCancellation() {
    const result = await onWithdrawLessonCancellationRequest(lesson.id);
    onNotice(result.ok ? `Cancellation request for ${lesson.title} withdrawn.` : result.error);
  }

  return <div className="teacher-week-inspector-body">
    <div className="teacher-week-student" data-testid="inspector-student">
      <div className={`avatar avatar-${student?.avatarColor ?? lesson.studentColor ?? "indigo"}`}>{student?.initials ?? lesson.studentInitials ?? initials(lesson.studentName ?? "Student")}</div>
      <div>
        <strong title={lesson.studentName}>{student?.name ?? lesson.studentName ?? "Student"}</strong>
        <span>
          {student?.level && <span className="teacher-week-level">{student.level}</span>}
          {student && <small>Attendance rate {student.attendance}%</small>}
        </span>
        {lesson.attendance && <small>Lesson attendance: {lesson.attendance === "attended" ? "Attended" : "No-show"}</small>}
      </div>
    </div>

    <div className="teacher-week-section" data-testid="inspector-plan">
      <span className="eyebrow">LESSON PLAN</span>
      <strong>{lesson.material?.title ?? lesson.title}</strong>
      {lesson.material?.courseTitle && <small>{lesson.material.position ? `Plan ${lesson.material.position} of ${lesson.material.total} · ` : ""}{lesson.material.courseTitle}</small>}
      {!lesson.material && <small>No lesson plan assigned yet.</small>}
      {files.length > 0 && <div className="lesson-material-files" data-testid="inspector-materials">
        {files.map((file) => <AsyncButton className="lesson-material-file" key={`${file.id}-${file.label}`} onAction={() => download(file)}>
          <Icon name="file" size={14} /><span>{file.label}</span><small>{fileSize(file.size)}</small><Icon name="download" size={14} />
        </AsyncButton>)}
      </div>}
    </div>

    <div className="teacher-week-section" data-testid="inspector-focus">
      <span className="eyebrow">FOCUS NOTES</span>
      <div className="lesson-tags">{lesson.focus.map((focus) => <span key={focus}>{focus}</span>)}</div>
      {lesson.notes && <p>{lesson.notes}</p>}
    </div>

    {completed && <div className="lesson-callout"><Icon name="check" size={16} /><div><strong>Evaluation Logged</strong>{lesson.feedback && <p>{lesson.feedback}</p>}{lesson.homework && <p>Homework: {lesson.homework}</p>}</div></div>}
    {lesson.cancellation?.status === "pending" && <div className="lesson-callout warning"><Icon name="clock" size={16} /><div><strong>Cancellation awaiting manager approval</strong><p>{lesson.cancellation.reason}</p></div></div>}

    <button type="button" className="primary-button teacher-week-launch" disabled={!joinable} aria-describedby="inspector-join-hint" onClick={() => void launch()}>
      <Icon name="video" size={15} /> Launch Classroom
    </button>
    <small id="inspector-join-hint" className="teacher-week-hint">{joinHint}{kind === "next-class" ? " This is your next class." : ""}</small>

    {!completed && lesson.status !== "cancelled" && <div className="teacher-week-actions">
      <button type="button" className="secondary-button compact-button" onClick={() => setCompleteOpen((open) => !open)} aria-expanded={completeOpen}><Icon name="check" size={14} /> Mark Completed</button>
      {cancellable && (lesson.cancellation?.status === "pending"
        ? <AsyncButton className="danger-outline-button compact-button" pendingLabel="Withdrawing…" onAction={withdrawCancellation}>Withdraw cancellation request</AsyncButton>
        : <button type="button" className="danger-outline-button compact-button" aria-label="Cancel lesson" onClick={() => setCancelOpen(true)}>Cancel</button>)}
    </div>}

    {completeOpen && !completed && <form id="inspector-complete-form" className="teacher-week-form" onSubmit={submitComplete}>
      <label>Attendance<select aria-label="Attendance" value={form.attendance} onChange={(event) => setForm({ ...form, attendance: event.target.value as TeacherAttendance })}><option value="attended">Attended</option><option value="no-show">No-show</option></select></label>
      <label>Evaluation<textarea aria-label="Feedback" rows={3} value={form.feedback} onChange={(event) => setForm({ ...form, feedback: event.target.value })} placeholder="What went well? What should the student practise next?" /></label>
      <label>Homework<textarea aria-label="Homework" rows={2} value={form.homework} onChange={(event) => setForm({ ...form, homework: event.target.value })} placeholder="Optional prep task for the student." /></label>
      <button type="submit" className="primary-button compact-button" disabled={saving} aria-busy={saving || undefined}>{saving ? <><Spinner />Saving…</> : <><Icon name="check" size={14} /> Save report</>}</button>
    </form>}

    {cancelOpen && <TeacherCancelRequestModal key={lesson.id} lesson={lesson} onSubmit={onRequestLessonCancellation} onClose={() => setCancelOpen(false)} onNotice={onNotice} />}
  </div>;
}
