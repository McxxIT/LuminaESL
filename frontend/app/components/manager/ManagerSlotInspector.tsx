"use client";

import { forwardRef } from "react";
import Icon from "../Icon";
import AsyncButton from "../shared/AsyncButton";
import { LessonStatusBadge } from "./parts";
import type { Lesson, LibraryItem } from "../../lib/school";
import { detachLibraryItem } from "../../lib/school/services";
import { formatLongDate } from "../../lib/student";
import type { WeekCell } from "../../lib/teacherWeek";

/** Everything the inspector shows about one lesson, resolved from the store by the Schedule screen. */
export type ManagerLessonDetail = {
  lesson: Lesson;
  teacherName: string;
  studentName: string;
  planTitle?: string;
  hasAbsence: boolean;
  started: boolean;
  canManage: boolean;
  canAttachLibrary: boolean;
  materials: LibraryItem[];
};

type ManagerSlotInspectorProps = {
  userId: string;
  cell: WeekCell | null;
  /** Lesson behind the selected cell (booked, next class, live or done). */
  detail?: ManagerLessonDetail;
  /** A cancelled lesson picked from "Cancelled this week": shown read-only, with no actions. */
  readOnlyLesson?: ManagerLessonDetail;
  teacherPaused: boolean;
  onChangePlan: () => void;
  onMaterials: () => void;
  onRecordAbsence: () => void;
  onBook: (date: string, time: string) => void;
  onNotice: (message: string) => void;
};

function LessonView({ userId, detail, readOnly, onChangePlan, onMaterials, onRecordAbsence, onNotice }: {
  userId: string;
  detail: ManagerLessonDetail;
  readOnly: boolean;
  onChangePlan: () => void;
  onMaterials: () => void;
  onRecordAbsence: () => void;
  onNotice: (message: string) => void;
}) {
  const { lesson } = detail;
  const open = lesson.status === "scheduled" || lesson.status === "live";
  const showAbsence = !readOnly && detail.canManage && detail.started && lesson.status !== "cancelled" && !detail.hasAbsence;
  const showMaterials = !readOnly && detail.canAttachLibrary && open;
  const showPlan = !readOnly && detail.canManage && open;
  const canRemove = !readOnly && detail.canAttachLibrary;

  return <div className="teacher-week-inspector-body">
    <div className="manager-detail-stats schedule-lesson-stats">
      <div><span className="eyebrow">TEACHER</span><strong>{detail.teacherName}</strong></div>
      <div><span className="eyebrow">STUDENT</span><strong>{detail.studentName}</strong></div>
      <div><span className="eyebrow">STATUS</span><LessonStatusBadge status={lesson.status} /></div>
    </div>
    <div className="teacher-week-section">
      <span className="eyebrow">LESSON</span>
      <strong>{lesson.title}</strong>
      <small>Room {lesson.roomCode ?? "—"}</small>
    </div>
    <div className="teacher-week-section"><span className="eyebrow">LESSON PLAN</span><p>{detail.planTitle ?? "No plan attached."}</p></div>
    {detail.materials.length > 0 && <div className="teacher-week-section" data-testid="manager-lesson-materials"><span className="eyebrow">LIBRARY MATERIALS</span>
      <div className="manager-mini-list">
        {detail.materials.map((item) => <div key={item.id}><strong>{item.title}<small className="manager-plan-line">{item.category}{item.status === "archived" ? " · archived" : ""}</small></strong>
          {canRemove && <AsyncButton className="secondary-button compact-button" pendingLabel="Removing…" aria-label={`Remove ${item.title}`} onAction={async () => {
            const result = await detachLibraryItem(userId, lesson.id, item.id);
            onNotice(result.ok ? `${item.title} removed from the lesson.` : result.error);
          }}>Remove</AsyncButton>}
        </div>)}
      </div>
    </div>}
    {lesson.cancelReason && <div className="teacher-week-section"><span className="eyebrow">CANCELLATION</span><p>{lesson.cancelReason}</p></div>}
    {lesson.feedback && <div className="teacher-week-section"><span className="eyebrow">TEACHER FEEDBACK</span><p>{lesson.feedback}</p></div>}
    {(showAbsence || showMaterials || showPlan) && <div className="teacher-week-actions">
      {showPlan && <button type="button" className="primary-button" onClick={onChangePlan}>Change plan</button>}
      {showMaterials && <button type="button" className="secondary-button" onClick={onMaterials}><Icon name="book" size={14} /> Materials</button>}
      {showAbsence && <button type="button" className="danger-outline-button" onClick={onRecordAbsence}>Record absence</button>}
    </div>}
  </div>;
}

function SlotNote({ cell, teacherPaused, onBook }: { cell: WeekCell; teacherPaused: boolean; onBook: (date: string, time: string) => void }) {
  if (cell.kind === "pending") return <p className="teacher-week-hint">Closure requested by teacher — approve in Approvals.</p>;
  if (cell.kind === "closed-approved") return <div className="teacher-week-section"><span className="eyebrow">CLOSED (APPROVED)</span><p>{cell.closure?.reason || "No reason given."}</p></div>;
  if (cell.kind === "shift-off") return <p className="teacher-week-hint">Outside teacher&apos;s open hours.</p>;
  if (cell.past) return <p className="teacher-week-hint">This slot has passed.</p>;
  return <>
    <button type="button" className="primary-button teacher-week-launch" disabled={teacherPaused} onClick={() => onBook(cell.date, cell.time)}>
      <Icon name="calendarAdd" size={15} /> Book for a student
    </button>
    {teacherPaused && <small className="teacher-week-hint">This teacher is paused. Reactivate them to book lessons.</small>}
  </>;
}

/** Manager/admin side inspector for the Schedule week grid. Holds every manager action; no teacher-only controls. */
const ManagerSlotInspector = forwardRef<HTMLElement, ManagerSlotInspectorProps>(function ManagerSlotInspector(
  { userId, cell, detail, readOnlyLesson, teacherPaused, onChangePlan, onMaterials, onRecordAbsence, onBook, onNotice }, ref,
) {
  const lessonActions = { onChangePlan, onMaterials, onRecordAbsence, onNotice };

  if (readOnlyLesson) {
    const { lesson } = readOnlyLesson;
    return <aside ref={ref} className="teacher-week-inspector" data-testid="manager-slot-inspector" aria-label="Schedule inspector" data-lesson-id={lesson.id} data-read-only="true">
      <div className="teacher-week-inspector-banner"><span>CANCELLED LESSON</span><span className="teacher-week-pill">CANCELLED</span></div>
      <div className="teacher-week-inspector-when">
        <span className="eyebrow">{formatLongDate(lesson.date)}</span>
        <strong className="teacher-week-inspector-times"><span>{lesson.time}</span><span aria-hidden="true">–</span><span>{lesson.endTime}</span></strong>
      </div>
      <LessonView userId={userId} detail={readOnlyLesson} readOnly {...lessonActions} />
    </aside>;
  }

  if (!cell) {
    return <aside ref={ref} className="teacher-week-inspector" data-testid="manager-slot-inspector" aria-label="Schedule inspector">
      <div className="teacher-week-inspector-banner">ACTIVE SLOT</div>
      <div className="teacher-week-inspector-empty" data-testid="inspector-empty">
        <Icon name="calendar" size={22} />
        <p>Select a slot in the weekly schedule to see its details and actions.</p>
      </div>
    </aside>;
  }

  return <aside ref={ref} className={`teacher-week-inspector kind-${cell.kind}`} data-testid="manager-slot-inspector" aria-label="Schedule inspector"
    data-date={cell.date} data-time={cell.time} data-kind={cell.kind}>
    <div className="teacher-week-inspector-banner"><span>ACTIVE SLOT</span><span className={`teacher-week-pill kind-${cell.kind}`}>{cell.kind.replace("-", " ").toUpperCase()}</span></div>
    <div className="teacher-week-inspector-when">
      <span className="eyebrow">{formatLongDate(cell.date)}</span>
      <strong className="teacher-week-inspector-times"><span>{cell.time}</span><span aria-hidden="true">–</span><span>{cell.endTime}</span></strong>
      <small>25-min 1-on-1 lesson</small>
    </div>
    {detail
      ? <LessonView key={detail.lesson.id} userId={userId} detail={detail} readOnly={false} {...lessonActions} />
      : <div className="teacher-week-inspector-body"><SlotNote cell={cell} teacherPaused={teacherPaused} onBook={onBook} /></div>}
  </aside>;
});

export default ManagerSlotInspector;
