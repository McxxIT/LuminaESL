"use client";

import type { ReactNode } from "react";
import Icon from "../Icon";
import { formatWeekRange } from "../../lib/teacherWeek";

type WeekToolbarProps = {
  weekStart: string;
  jumpDate: string;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  onJump: (value: string) => void;
  dateAriaLabel: string;
  /** Extra controls (e.g. a teacher picker), rendered after the week range. Nothing renders when empty. */
  children?: ReactNode;
};

/** Week navigation shared by the teacher "Booking slots" and the manager Schedule screens. */
export default function WeekToolbar({ weekStart, jumpDate, onPrev, onNext, onToday, onJump, dateAriaLabel, children }: WeekToolbarProps) {
  return <div className="teacher-week-toolbar">
    <div className="teacher-slot-nav">
      <button type="button" aria-label="Previous week" onClick={onPrev}><Icon name="chevronLeft" size={15} /></button>
      <button type="button" className="teacher-week-today" onClick={onToday}>Today</button>
      <button type="button" aria-label="Next week" onClick={onNext}><Icon name="chevronRight" size={15} /></button>
    </div>
    <strong className="teacher-week-range-label" data-testid="week-range">{formatWeekRange(weekStart)}</strong>
    {children}
    <label className="teacher-slot-date"><Icon name="calendar" size={15} /><input type="date" value={jumpDate} onChange={(event) => onJump(event.target.value)} aria-label={dateAriaLabel} /></label>
  </div>;
}
