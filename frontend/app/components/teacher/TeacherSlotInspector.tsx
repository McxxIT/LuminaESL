"use client";

import { forwardRef } from "react";
import Icon from "../Icon";
import TeacherSlotInspectorBooked from "./TeacherSlotInspectorBooked";
import TeacherSlotInspectorOpen from "./TeacherSlotInspectorOpen";
import type { CancelLessonRequestInput, CompleteLessonInput } from "./useTeacherWorkspace";
import type { ServiceCall } from "../../lib/school/services";
import { formatLongDate } from "../../lib/student";
import type { WeekCell, WeekCellKind } from "../../lib/teacherWeek";
import type { TeacherStudent } from "../../lib/types";

export type InspectorActions = {
  onOpenSlot: (date: string, time: string) => ServiceCall<unknown>;
  onRequestSlotClosure: (date: string, time: string, reason: string) => ServiceCall<unknown>;
  onCancelSlotClosureRequest: (date: string, time: string) => ServiceCall<unknown>;
  onCompleteLesson: (id: string, input: CompleteLessonInput) => ServiceCall<unknown>;
  onRequestLessonCancellation: (id: string, input: CancelLessonRequestInput) => ServiceCall<unknown>;
  onWithdrawLessonCancellationRequest: (id: string) => ServiceCall<unknown>;
  onNotice: (message: string) => void;
};

type InspectorProps = InspectorActions & {
  cell: WeekCell | null;
  students: TeacherStudent[];
  now: Date;
};

const pillLabels: Record<WeekCellKind, string> = {
  live: "LIVE",
  booked: "BOOKED",
  "next-class": "NEXT CLASS",
  open: "OPEN",
  pending: "PENDING",
  completed: "DONE",
  "shift-off": "SHIFT OFF",
  "closed-approved": "CLOSED",
};

const TeacherSlotInspector = forwardRef<HTMLElement, InspectorProps>(function TeacherSlotInspector({ cell, students, now, ...actions }, ref) {
  if (!cell) {
    return <aside ref={ref} className="teacher-week-inspector" data-testid="slot-inspector" aria-label="Active slot inspector">
      <div className="teacher-week-inspector-banner">ACTIVE SLOT</div>
      <div className="teacher-week-inspector-empty" data-testid="inspector-empty">
        <Icon name="calendar" size={22} />
        <p>Select a slot in the weekly schedule to see its details and actions.</p>
      </div>
    </aside>;
  }

  const isLesson = cell.status === "booked" && Boolean(cell.lesson);
  return <aside ref={ref} className={`teacher-week-inspector kind-${cell.kind}`} data-testid="slot-inspector" aria-label="Active slot inspector"
    data-date={cell.date} data-time={cell.time} data-status={cell.status} data-kind={cell.kind}>
    <div className="teacher-week-inspector-banner">
      <span>ACTIVE SLOT</span>
      <span className={`teacher-week-pill kind-${cell.kind}`} data-testid="inspector-status">
        {cell.kind === "closed-approved" && <span role="img" aria-label="Closed (approved)"><Icon name="lock" size={12} /></span>}
        {cell.kind === "shift-off" && <span role="img" aria-label="Shift off"><Icon name="lock" size={12} /></span>}
        {pillLabels[cell.kind]}
      </span>
    </div>
    <div className="teacher-week-inspector-when">
      <span className="eyebrow">{formatLongDate(cell.date)}</span>
      <strong className="teacher-week-inspector-times">
        <span data-testid="inspector-start">{cell.time}</span>
        <span aria-hidden="true">–</span>
        <span data-testid="inspector-end">{cell.endTime}</span>
      </strong>
      <small>25-min 1-on-1 Dedicated Room</small>
    </div>
    {isLesson && cell.lesson
      ? <TeacherSlotInspectorBooked key={cell.lesson.id} lesson={cell.lesson} kind={cell.kind} students={students} now={now} {...actions} />
      : <TeacherSlotInspectorOpen key={`${cell.date}-${cell.time}`} cell={cell} now={now} {...actions} />}
  </aside>;
});

export default TeacherSlotInspector;
