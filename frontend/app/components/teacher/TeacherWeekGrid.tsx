"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import Icon from "../Icon";
import { formatStartRelative } from "../../lib/scheduling";
import { parseISODate } from "../../lib/student";
import { initialScrollRow, timezoneLabel, type Week, type WeekCell, type WeekCellKind } from "../../lib/teacherWeek";

export type SlotSelection = { date: string; time: string };

type WeekGridProps = {
  week: Week;
  selection: SlotSelection | null;
  timezone: string;
  now: Date;
  onSelect: (selection: SlotSelection) => void;
  /** Footer text of an open cell; defaults to the teacher wording. */
  openFootLabel?: string;
};

export const kindLabels: Record<WeekCellKind, string> = {
  open: "Open",
  booked: "Booked",
  "next-class": "Next class",
  live: "Live",
  completed: "Done",
  pending: "Pending closure",
  "shift-off": "Shift off",
  "closed-approved": "Closed (approved)",
};

const weekday = (date: string) => parseISODate(date).toLocaleDateString("en-US", { weekday: "short" });
const dayLabel = (date: string) => parseISODate(date).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }).replace(",", "");

function cellLabel(cell: WeekCell) {
  const who = cell.lesson ? `, ${cell.lesson.studentName}` : "";
  return `${dayLabel(cell.date)}, ${cell.time} to ${cell.endTime}, ${kindLabels[cell.kind]}${who}${cell.past ? ", past" : ""}`;
}

const DEFAULT_OPEN_FOOT = "Available - Click to manage";

function CellBody({ cell, now, openFootLabel }: { cell: WeekCell; now: Date; openFootLabel: string }) {
  const lesson = cell.lesson;
  if (lesson && (cell.kind === "booked" || cell.kind === "next-class" || cell.kind === "live" || cell.kind === "completed")) {
    const badge = cell.kind === "completed" ? "DONE" : cell.kind === "next-class" ? "NEXT CLASS" : cell.kind === "live" ? "LIVE" : "BOOKED";
    const unit = lesson.material?.title ?? lesson.title;
    const footer = cell.kind === "completed" ? "Evaluation Logged"
      : cell.kind === "live" ? "Confirmed · Launch"
        : cell.kind === "next-class" ? `${formatStartRelative(cell.date, cell.time, now)} · Details` : "Confirmed";
    return <>
      <span className="teacher-week-badge">{badge}</span>
      <span className="teacher-week-range">{cell.time}–{cell.endTime}</span>
      <strong className="teacher-week-name" title={lesson.studentName}>{lesson.studentName}</strong>
      <small className="teacher-week-unit" title={unit}>{unit}</small>
      <small className="teacher-week-foot">{footer}</small>
    </>;
  }
  if (cell.kind === "pending") return <>
    <span className="teacher-week-badge">PENDING</span>
    <span className="teacher-week-range">{cell.time}–{cell.endTime}</span>
    <small className="teacher-week-foot">Awaiting manager</small>
  </>;
  if (cell.kind === "closed-approved") {
    const reason = cell.closure?.reason ?? "";
    return <>
      <span className="teacher-week-badge"><span className="teacher-week-closed-icon" role="img" aria-label="Closed (approved)"><Icon name="lock" size={10} /></span>CLOSED</span>
      <small className="teacher-week-foot teacher-week-closed-label" title="Closed · Approved by manager"><Icon name="check" size={10} /> Approved</small>
      {reason && <small className="teacher-week-unit" data-testid="closure-reason" title={reason}>{reason}</small>}
    </>;
  }
  if (cell.kind === "shift-off") return <span className="teacher-week-lock" role="img" aria-label="Shift off"><Icon name="lock" size={14} /></span>;
  return <>
    <span className="teacher-week-open-title"><Icon name="plus" size={12} /> Open Slot</span>
    <small className="teacher-week-unit">{cell.rejected ? "Closure declined" : "1:1 · 25 min"}</small>
    <small className="teacher-week-foot">{openFootLabel}</small>
  </>;
}

export default function TeacherWeekGrid({ week, selection, timezone, now, onSelect, openFootLabel = DEFAULT_OPEN_FOOT }: WeekGridProps) {
  const [focus, setFocus] = useState<{ day: number; row: number } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const latest = useRef({ week, now });
  useEffect(() => { latest.current = { week, now }; });
  const weekStart = week.days[0]?.date;

  // Open each week scrolled to its relevant row. Keyed on the week only, so the 30s clock tick and
  // slot selection never re-scroll; it sets the grid container's scrollTop (no focus, no page scroll).
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    const row = initialScrollRow(latest.current.week, latest.current.now);
    const target = container.querySelectorAll<HTMLElement>('[data-testid="teacher-week-time"]')[row];
    const header = container.querySelector<HTMLElement>(".teacher-week-corner");
    if (!target) return;
    const offset = target.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop;
    container.scrollTop = Math.max(0, offset - (header?.offsetHeight ?? 0));
  }, [weekStart]);
  const rows = week.days[0]?.cells.length ?? 0;
  const selectedDay = selection ? week.days.findIndex((day) => day.date === selection.date) : -1;
  const selectedRow = selectedDay >= 0 ? week.days[selectedDay].cells.findIndex((cell) => cell.time === selection?.time) : -1;
  const active = focus && focus.day < 7 && focus.row < rows ? focus : selectedRow >= 0 ? { day: selectedDay, row: selectedRow } : { day: 0, row: 0 };

  function moveFocus(event: KeyboardEvent<HTMLDivElement>, day: number, row: number) {
    const keys: Record<string, [number, number]> = {
      ArrowLeft: [Math.max(0, day - 1), row],
      ArrowRight: [Math.min(6, day + 1), row],
      ArrowUp: [day, Math.max(0, row - 1)],
      ArrowDown: [day, Math.min(rows - 1, row + 1)],
      Home: [0, row],
      End: [6, row],
    };
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const cell = week.days[day].cells[row];
      onSelect({ date: cell.date, time: cell.time });
      return;
    }
    const next = keys[event.key];
    if (!next) return;
    event.preventDefault();
    setFocus({ day: next[0], row: next[1] });
    const target = event.currentTarget.closest('[role="grid"]')?.querySelector<HTMLElement>(`[data-cell="${next[0]}-${next[1]}"]`);
    target?.focus();
  }

  function scrollToDay(date: string) {
    const header = document.querySelector<HTMLElement>(`[data-testid="teacher-week-day-header"][data-date="${date}"]`);
    header?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  }

  return <>
    <div className="teacher-week-chips" aria-label="Jump to day">
      {week.days.map((day) => <button type="button" key={day.date} data-testid="day-chip" data-date={day.date} className={day.isToday ? "is-today" : undefined} onClick={() => scrollToDay(day.date)}>
        {weekday(day.date)} {parseISODate(day.date).getDate()}
      </button>)}
    </div>
    <div className="teacher-week-scroll" ref={scrollRef} data-testid="teacher-week-scroll">
      <div role="grid" aria-label="Weekly schedule" data-testid="teacher-week-grid" className="teacher-week-grid">
        <div role="row" className="teacher-week-row">
          <div role="columnheader" className="teacher-week-corner"><span data-testid="week-timezone" title={timezone || "Local time"} aria-label={`Timezone: ${timezone || "Local time"}`}>{timezoneLabel(timezone)}</span></div>
          {week.days.map((day) => <div role="columnheader" key={day.date} data-testid="teacher-week-day-header" data-date={day.date} className={`teacher-week-day${day.isToday ? " is-today" : ""}`}>
            <span className="teacher-week-date-badge"><small>{weekday(day.date).toUpperCase()}</small><strong>{parseISODate(day.date).getDate()}</strong></span>
            <span className="teacher-week-counts" data-testid="day-counts">{day.counts.open} OPEN · {day.counts.booked} BOOKED</span>
          </div>)}
        </div>
        {Array.from({ length: rows }, (_, row) => <div role="row" className="teacher-week-row" key={row}>
          <div role="rowheader" data-testid="teacher-week-time" className="teacher-week-time">{week.days[0].cells[row].time}</div>
          {week.days.map((day, dayIndex) => {
            const cell = day.cells[row];
            const selected = selection?.date === cell.date && selection.time === cell.time;
            const isActive = active.day === dayIndex && active.row === row;
            return <div role="gridcell" key={cell.date} data-testid="teacher-week-cell" data-cell={`${dayIndex}-${row}`}
              data-date={cell.date} data-time={cell.time} data-end={cell.endTime} data-status={cell.status} data-kind={cell.kind} data-past={String(cell.past)}
              aria-selected={selected} aria-label={cellLabel(cell)} tabIndex={isActive ? 0 : -1}
              className={`teacher-week-cell kind-${cell.kind}${cell.past ? " is-past" : ""}${selected ? " is-selected" : ""}${day.isToday ? " is-today" : ""}`}
              onClick={() => { setFocus({ day: dayIndex, row }); onSelect({ date: cell.date, time: cell.time }); }}
              onKeyDown={(event) => moveFocus(event, dayIndex, row)}>
              {selected && <span className="teacher-week-select-pill">SELECT</span>}
              <CellBody cell={cell} now={now} openFootLabel={openFootLabel} />
            </div>;
          })}
        </div>)}
      </div>
    </div>
    <div className="teacher-week-legend" data-testid="week-legend">
      <span><i className="legend-session" />25-minute standardized 1:1 session length</span>
      <span><i className="legend-grace" />5-minute administrative grace interval</span>
      <span data-testid="legend-closed-approved"><i className="legend-closed-approved" />Closed (approved)</span>
      <span className="teacher-week-totals">This week: <strong data-testid="week-total-open">{week.totals.open}</strong> open · <strong data-testid="week-total-booked">{week.totals.booked}</strong> booked</span>
    </div>
  </>;
}
