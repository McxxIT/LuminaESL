"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Icon from "../Icon";
import WeekToolbar from "../shared/WeekToolbar";
import TeacherWeekGrid, { type SlotSelection } from "../teacher/TeacherWeekGrid";
import ManagerBookOnBehalfModal, { type BookingDraft } from "./ManagerBookOnBehalfModal";
import ManagerSlotInspector, { type ManagerLessonDetail } from "./ManagerSlotInspector";
import { PlanPickerModal } from "./CurriculumForms";
import { LibraryPickerModal } from "./LibraryForms";
import { AbsenceModal } from "./PeopleForms";
import { useSchool } from "../../lib/hooks/useSchool";
import {
  absencesForTeacher,
  activeCourseProgress,
  attachablePlans,
  can,
  lessonById,
  lessonPlanForLesson,
  libraryForLesson,
  nameOf,
  teacherScheduleView,
  teachersForUser,
  teamWeekView,
  type SchoolData,
  type SchoolUser,
} from "../../lib/school";
import { assignPlanToLesson, recordTeacherAbsence } from "../../lib/school/services";
import { isSlotInPast } from "../../lib/scheduling";
import { formatLessonDate, todayISO } from "../../lib/student";
import { buildWeekSlots, deriveWeek, shiftWeek, weekDates, weekStartOf } from "../../lib/teacherWeek";

type Dialog = { kind: "plan" | "library" | "absence" } | { kind: "book"; draft: BookingDraft } | null;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const STACK_BREAKPOINT = 1000;

/** Manager/admin Schedule: the teacher weekly grid for one selected teacher, a team summary and a manager inspector. */
export default function ManagerSchedule({ user, onNotice }: { user: SchoolUser; onNotice: (message: string) => void }) {
  const [weekStart, setWeekStart] = useState(() => weekStartOf(todayISO()));
  const [jumpDate, setJumpDate] = useState(() => todayISO());
  const [teacherChoice, setTeacherChoice] = useState("");
  const [selection, setSelection] = useState<SlotSelection | null>(null);
  const [cancelledLessonId, setCancelledLessonId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [now, setNow] = useState(() => new Date());
  const inspectorRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const selectTeachers = useCallback((data: SchoolData) => teachersForUser(data, user), [user]);
  const teachers = useSchool(selectTeachers);
  const teacherId = teachers.some((teacher) => teacher.id === teacherChoice) ? teacherChoice
    : teachers.find((teacher) => teacher.status === "active")?.id ?? teachers[0]?.id ?? "";
  const teacher = teachers.find((item) => item.id === teacherId);
  const teacherPaused = Boolean(teacher && teacher.status !== "active");

  // The school store keeps no teacher timezone, so the grid shows lesson times as stored ("Local time").
  const selectSchedule = useCallback((data: SchoolData) => teacherScheduleView(data, teacherId), [teacherId]);
  const schedule = useSchool(selectSchedule);
  const weekSlots = useMemo(
    () => buildWeekSlots({ weekStart, closures: schedule.closedSlots, openedSlots: schedule.openedSlots, lessons: schedule.lessons }),
    [weekStart, schedule],
  );
  const week = useMemo(() => deriveWeek(weekSlots, schedule.lessons, now), [weekSlots, schedule, now]);
  const selectedCell = selection
    ? week.days.find((day) => day.date === selection.date)?.cells.find((cell) => cell.time === selection.time) ?? null
    : null;
  const cancelled = useMemo(() => {
    const dates = weekDates(weekStart);
    return schedule.lessons.filter((lesson) => lesson.status === "cancelled" && dates.includes(lesson.date))
      .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
  }, [schedule, weekStart]);

  const teamIds = useMemo(() => teachers.map((item) => item.id), [teachers]);
  const selectTeam = useCallback((data: SchoolData) => teamWeekView(data, teamIds, weekStart, false).reduce((sum, day) => ({
    lessons: sum.lessons + day.items.filter((item) => item.kind === "lesson" && item.lesson.status !== "cancelled").length,
    open: sum.open + day.openCount,
  }), { lessons: 0, open: 0 }), [teamIds, weekStart]);
  const team = useSchool(selectTeam);

  // The lesson the inspector (and its dialogs) works on: a picked cancelled lesson, else the selected cell's lesson.
  const focusLessonId = cancelledLessonId ?? (selectedCell?.status === "booked" ? selectedCell.lesson?.id : undefined);
  const selectDetail = useCallback((data: SchoolData) => {
    const lesson = lessonById(data, focusLessonId);
    if (!lesson) return { detail: undefined, preferredCourseId: undefined };
    const detail: ManagerLessonDetail = {
      lesson,
      teacherName: nameOf(data, lesson.teacherId),
      studentName: nameOf(data, lesson.studentId),
      planTitle: lessonPlanForLesson(data, lesson)?.title,
      hasAbsence: absencesForTeacher(data, lesson.teacherId).some((absence) => absence.lessonId === lesson.id),
      started: isSlotInPast(lesson.date, lesson.time),
      canManage: can(data, user, "lesson.attachPlan", { lessonId: lesson.id }),
      canAttachLibrary: can(data, user, "lesson.attachLibraryItem", { lessonId: lesson.id }),
      materials: libraryForLesson(data, lesson.id),
    };
    return { detail, preferredCourseId: activeCourseProgress(data, lesson.studentId)?.courseId };
  }, [focusLessonId, user]);
  const { detail, preferredCourseId } = useSchool(selectDetail);
  const selectPlans = useCallback((data: SchoolData) => attachablePlans(data, user), [user]);
  const planGroups = useSchool(selectPlans);

  function goToWeek(next: string) {
    setWeekStart(next);
    setSelection(null);
    setCancelledLessonId(null);
  }

  function jumpTo(value: string) {
    setJumpDate(value);
    if (!ISO_DATE.test(value) || Number.isNaN(new Date(`${value}T12:00:00`).getTime())) return;
    goToWeek(weekStartOf(value));
  }

  function goToday() {
    const today = todayISO();
    setJumpDate(today);
    goToWeek(weekStartOf(today));
  }

  function chooseTeacher(next: string) {
    setTeacherChoice(next);
    setSelection(null);
    setCancelledLessonId(null);
  }

  function revealInspector() {
    if (window.innerWidth >= STACK_BREAKPOINT) return;
    window.requestAnimationFrame(() => {
      const panel = inspectorRef.current;
      if (!panel) return;
      const rect = panel.getBoundingClientRect();
      if (rect.top < 0 || rect.top > window.innerHeight - 80) panel.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function select(next: SlotSelection) {
    setSelection(next);
    setCancelledLessonId(null);
    revealInspector();
  }

  function pickCancelled(id: string) {
    setSelection(null);
    setCancelledLessonId(id);
    revealInspector();
  }

  const today = todayISO();
  const bookDate = weekDates(weekStart).includes(today) ? today : weekStart;
  const lesson = detail?.lesson;
  const lessonLabel = lesson ? `${lesson.title} · ${detail.teacherName} → ${detail.studentName} · ${formatLessonDate(lesson.date)} ${lesson.time}` : "";

  return <div className="role-workspace teacher-page">
    <section className="page-heading student-page-heading">
      <div>
        <p className="eyebrow">{user.role === "admin" ? "SCHOOL SCHEDULE" : "TEAM SCHEDULE"}</p>
        <h1>Schedule</h1>
        <p className="subheading">One teacher&apos;s week at a time. Pick a slot to see its lesson, manage plans and materials, or book for a student.</p>
      </div>
      <div className="page-heading-actions">
        <button type="button" className="primary-button" disabled={!teacherId || teacherPaused} onClick={() => setDialog({ kind: "book", draft: { teacherId, date: bookDate, time: "" } })}><Icon name="calendarAdd" size={15} /> Book a lesson</button>
      </div>
    </section>

    <div className="manager-week-summary" data-testid="manager-week-summary">
      <span>Team this week: <strong data-testid="team-week-lessons">{team.lessons}</strong> lesson{team.lessons === 1 ? "" : "s"} · <strong data-testid="team-week-open">{team.open}</strong> open slot{team.open === 1 ? "" : "s"}</span>
      {teacher && <span>{teacher.name}: <strong>{week.totals.booked}</strong> booked · <strong>{week.totals.open}</strong> open</span>}
      {teacherPaused && <span className="manager-week-paused">This teacher is paused; booking is off until they are reactivated.</span>}
    </div>

    <section className="teacher-week-page">
      <div className="teacher-week-split">
        <div className="panel teacher-week-panel">
          <WeekToolbar weekStart={weekStart} jumpDate={jumpDate} onPrev={() => goToWeek(shiftWeek(weekStart, -1))} onNext={() => goToWeek(shiftWeek(weekStart, 1))}
            onToday={goToday} onJump={jumpTo} dateAriaLabel="Schedule date">
            <label className="manager-week-teacher"><Icon name="filter" size={15} /><select value={teacherId} onChange={(event) => chooseTeacher(event.target.value)} aria-label="Teacher" disabled={teachers.length === 0}>
              {teachers.map((item) => <option key={item.id} value={item.id}>{item.name}{item.status !== "active" ? " (paused)" : ""}</option>)}
              {teachers.length === 0 && <option value="">No teachers yet</option>}
            </select></label>
          </WeekToolbar>
          <TeacherWeekGrid week={week} selection={selection} timezone="" now={now} onSelect={select} openFootLabel="Open - Click to book" />
        </div>

        <div className="teacher-week-side">
          <ManagerSlotInspector ref={inspectorRef} userId={user.id} cell={cancelledLessonId ? null : selectedCell}
            detail={cancelledLessonId ? undefined : detail} readOnlyLesson={cancelledLessonId ? detail : undefined} teacherPaused={teacherPaused}
            onChangePlan={() => setDialog({ kind: "plan" })} onMaterials={() => setDialog({ kind: "library" })} onRecordAbsence={() => setDialog({ kind: "absence" })}
            onBook={(date, time) => setDialog({ kind: "book", draft: { teacherId, date, time } })} onNotice={onNotice} />
          <section className="panel teacher-week-upcoming" data-testid="manager-cancelled-list" aria-label="Cancelled this week">
            <div className="teacher-week-upcoming-head"><Icon name="x" size={15} /><h2>Cancelled this week</h2></div>
            {cancelled.length === 0
              ? <p className="teacher-week-hint">No cancelled lessons this week</p>
              : <ul>{cancelled.map((item) => <li key={item.id}>
                <button type="button" className={`manager-cancelled-row${cancelledLessonId === item.id ? " is-selected" : ""}`} onClick={() => pickCancelled(item.id)}>
                  <strong className="teacher-week-upcoming-time">{formatLessonDate(item.date)} {item.time}</strong>
                  <span>{item.studentName}</span>
                  <small>CANCELLED</small>
                </button>
              </li>)}</ul>}
          </section>
        </div>
      </div>
    </section>

    {dialog?.kind === "plan" && lesson && <PlanPickerModal lessonLabel={lessonLabel} groups={planGroups} currentPlanId={lesson.lessonPlanId} preferredCourseId={preferredCourseId}
      onClose={() => setDialog(null)}
      onSubmit={async (planId) => {
        const result = await assignPlanToLesson(user.id, lesson.id, planId);
        if (result.ok) onNotice(planId ? "Plan updated. The teacher and student see it now." : "Plan removed from the lesson.");
        return result;
      }} />}
    {dialog?.kind === "library" && lesson && <LibraryPickerModal user={user} lessonId={lesson.id} lessonLabel={lessonLabel}
      lessonOpen={lesson.status === "scheduled" || lesson.status === "live"}
      onNotice={onNotice} onClose={() => setDialog(null)} />}
    {dialog?.kind === "absence" && lesson && <AbsenceModal lessonLabel={lessonLabel}
      onClose={() => setDialog(null)}
      onSubmit={async (note) => {
        const result = await recordTeacherAbsence(user.id, lesson.id, note);
        if (result.ok) onNotice("Absence recorded. The lesson is cancelled and the student refunded.");
        return result;
      }} />}
    {dialog?.kind === "book" && <ManagerBookOnBehalfModal user={user} initial={dialog.draft} teachers={teachers} onBooked={onNotice} onClose={() => setDialog(null)} />}
  </div>;
}
