"use client";

import { useMemo, useState, type FormEvent } from "react";
import Icon from "../Icon";
import StudentModal from "./StudentModal";
import LessonRating from "./LessonRating";
import AsyncButton from "../shared/AsyncButton";
import JoinMeetingButton from "../shared/JoinMeetingButton";
import Spinner from "../shared/Spinner";
import type { BookableTutor, BookLessonInput } from "./useStudentWorkspace";
import type { RateLessonInput, ServiceCall } from "../../lib/school/services";
import { buildDaySlots, canJoinLesson, findNextOpenSlot, hasLessonStarted, isSlotInPast, lessonPhase } from "../../lib/scheduling";
import { formatLessonTime } from "../../lib/lesson-time";
import { useLiveNow } from "../../lib/hooks/useLiveNow";
import { downloadAttachmentFile } from "../../lib/school/attachment-download";
import { downloadTextFile, formatLessonDate, formatLongDate, isoDaysFromNow, todayISO } from "../../lib/student";
import type { LessonDecision } from "../../lib/school";
import type { LessonLibraryMaterial, StudentLesson, TeacherLesson, TeacherSlotClosure, TeacherSlotOpening } from "../../lib/types";

type TutorSchedule = { closedSlots: TeacherSlotClosure[]; openedSlots: TeacherSlotOpening[]; lessons: TeacherLesson[] };

type LessonsProps = {
  lessons: StudentLesson[];
  creditHours: number;
  /** Teachers this student can book with (their enrolled teachers). */
  tutors: BookableTutor[];
  /** Live slot rules and every student's bookings for a teacher. */
  getTutorSchedule: (teacherId: string) => TutorSchedule;
  onBookLesson: (input: BookLessonInput) => ServiceCall<StudentLesson>;
  onRescheduleLesson: (id: string, date: string, time: string) => ServiceCall<StudentLesson>;
  onCancelLesson: (id: string, reason: string) => ServiceCall<{ refunded: boolean }>;
  onRebookLesson: (id: string, date: string, time: string) => ServiceCall<StudentLesson>;
  onRateLesson: (id: string, input: RateLessonInput) => ServiceCall<unknown>;
  onNotice: (message: string) => void;
  /** Decided cancellation requests on this student's lessons, newest first. */
  decisions?: LessonDecision[];
  /** Denser lesson rows, from the `compactSchedule` preference. */
  compact?: boolean;
  /** Viewer profile timezone used by the `showLocalTimezone` preference. */
  timezone?: string;
  /** Append the timezone label to lesson times, from `showLocalTimezone`. */
  showTimezone?: boolean;
};

/** Decisions are always attributed to the school, never to a named reviewer. */
const SCHOOL_LABEL = "Your school";

function missingMeetingNotice(lesson: StudentLesson) {
  return lesson.roomCode
    ? `Your meeting link isn't ready yet. Your tutor will share it before the lesson starts (classroom ${lesson.roomCode}).`
    : "Your meeting link isn't ready yet. Your tutor will share it before the lesson starts.";
}

function formatDecisionDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "an unknown date" : date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

const tabs = [
  { key: "upcoming", label: "Upcoming" },
  { key: "completed", label: "Completed" },
  { key: "cancelled", label: "Cancelled" },
] as const;

const focusOptions = ["Conversation practice", "Business English", "IELTS speaking", "Pronunciation clinic", "Grammar foundations", "Academic writing"];

function lessonSummary(lesson: StudentLesson) {
  const scoreLines = lesson.scores?.map((score) => `${score.label}: ${score.value.toFixed(1)}/5.0`).join("\n") ?? "No scores recorded.";
  const corrections = lesson.corrections?.map((item) => `- "${item.from}" → "${item.to}"`).join("\n") ?? "None recorded.";
  return [
    "LUMINA ESL — LESSON SUMMARY",
    "==============================",
    `Lesson: ${lesson.title}`,
    `Tutor: ${lesson.tutor}`,
    `Date: ${formatLongDate(lesson.date)}`,
    `Time: ${lesson.time}–${lesson.endTime} (${lesson.duration} minutes)`,
    `Focus: ${lesson.focus.join(", ")}`,
    "",
    "TEACHER FEEDBACK",
    lesson.feedback ?? "No feedback recorded.",
    "",
    "SCORES",
    scoreLines,
    "",
    "TARGET CORRECTIONS",
    corrections,
    "",
    "NOTES",
    lesson.notes ?? "No lesson notes.",
  ].join("\n");
}

function formatSize(size: number) {
  return size > 1048576 ? `${(size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(size / 1024))} KB`;
}

export default function StudentLessons({ lessons, creditHours, tutors: bookableTutors, getTutorSchedule, onBookLesson, onRescheduleLesson, onCancelLesson, onRebookLesson, onRateLesson, onNotice, decisions = [], compact = false, timezone = "", showTimezone = false }: LessonsProps) {
  const { now, ready } = useLiveNow();
  const timeOptions = { timezone, showTimezone };
  const decisionsByLesson = useMemo(() => {
    const map = new Map<string, LessonDecision[]>();
    for (const decision of decisions) map.set(decision.lessonId, [...(map.get(decision.lessonId) ?? []), decision]);
    return map;
  }, [decisions]);

  async function downloadMaterial(item: LessonLibraryMaterial) {
    try {
      if (await downloadAttachmentFile({ id: item.attachmentId, name: item.fileName, storageKey: item.storageKey })) onNotice(`Downloaded ${item.fileName}.`);
      else onNotice(`${item.fileName} is not available on this device yet.`);
    } catch {
      onNotice(`Could not download ${item.fileName}. Try again.`);
    }
  }

  function availableSlotsFor(tutorId: string | undefined, date: string, excludeLessonId?: string) {
    if (!tutorId) return [];
    const schedule = getTutorSchedule(tutorId);
    return buildDaySlots({
      date,
      closures: schedule.closedSlots,
      openedSlots: schedule.openedSlots,
      lessons: schedule.lessons,
      excludedLessonId: excludeLessonId,
      includeClosed: false,
    }).filter((slot) => !isSlotInPast(date, slot.time));
  }

  const initialDate = isoDaysFromNow(1);
  const initialTutor = bookableTutors[0]?.id ?? "";
  const [tab, setTab] = useState<(typeof tabs)[number]["key"]>("upcoming");
  const [query, setQuery] = useState("");
  const [tutorFilter, setTutorFilter] = useState("all");
  const [selectedLesson, setSelectedLesson] = useState<StudentLesson | null>(null);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [rescheduleTarget, setRescheduleTarget] = useState<StudentLesson | null>(null);
  const [cancelTarget, setCancelTarget] = useState<StudentLesson | null>(null);
  const [bookForm, setBookForm] = useState({ tutor: initialTutor, title: "Conversation practice", date: initialDate, time: availableSlotsFor(initialTutor, initialDate)[0]?.time ?? "", notes: "" });
  const [rescheduleForm, setRescheduleForm] = useState({ date: initialDate, time: "" });
  const [cancelReason, setCancelReason] = useState("Schedule conflict");
  const [busy, setBusy] = useState<"book" | "reschedule" | "cancel" | null>(null);

  const tutors = useMemo(() => Array.from(new Set(lessons.map((lesson) => lesson.tutor))), [lessons]);
  const counts = useMemo(() => ({
    upcoming: lessons.filter((lesson) => lesson.status === "upcoming").length,
    completed: lessons.filter((lesson) => lesson.status === "completed").length,
    cancelled: lessons.filter((lesson) => lesson.status === "cancelled").length,
  }), [lessons]);

  const bookingSlots = availableSlotsFor(bookForm.tutor, bookForm.date);
  const rescheduleSlots = rescheduleTarget
    ? availableSlotsFor(rescheduleTarget.tutorId, rescheduleForm.date, rescheduleTarget.id)
    : [];

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    return lessons
      .filter((lesson) => lesson.status === tab)
      .filter((lesson) => tutorFilter === "all" || lesson.tutor === tutorFilter)
      .filter((lesson) => !search || `${lesson.title} ${lesson.tutor} ${lesson.focus.join(" ")}`.toLowerCase().includes(search))
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  }, [lessons, query, tab, tutorFilter]);

  function openBooking() {
    const date = isoDaysFromNow(1);
    const slots = availableSlotsFor(initialTutor, date);
    setBookForm({ tutor: initialTutor, title: "Conversation practice", date, time: slots[0]?.time ?? "", notes: "" });
    setBookingOpen(true);
  }

  function handleBookingTutor(tutor: string) {
    const slots = availableSlotsFor(tutor, bookForm.date);
    setBookForm((current) => ({
      ...current,
      tutor,
      time: slots.some((slot) => slot.time === current.time) ? current.time : slots[0]?.time ?? "",
    }));
  }

  function handleBookingDate(date: string) {
    const slots = availableSlotsFor(bookForm.tutor, date);
    setBookForm((current) => ({
      ...current,
      date,
      time: slots.some((slot) => slot.time === current.time) ? current.time : slots[0]?.time ?? "",
    }));
  }

  async function submitBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const tutor = bookableTutors.find((item) => item.id === bookForm.tutor);
    if (!tutor || !bookForm.date || bookForm.date < todayISO()) {
      onNotice("Choose a valid future date for your lesson.");
      return;
    }
    if (!bookForm.time || !bookingSlots.some((slot) => slot.time === bookForm.time)) {
      onNotice("Choose an open 25-minute slot for your lesson.");
      return;
    }
    setBusy("book");
    try {
      const result = await onBookLesson({
        teacherId: tutor.id,
        date: bookForm.date,
        time: bookForm.time,
        title: bookForm.title,
        focus: [bookForm.title.split(" ")[0], "Tutoring"],
        notes: bookForm.notes.trim() || `Focus on ${bookForm.title.toLowerCase()} with ${tutor.name}.`,
      });
      if (!result.ok) {
        onNotice(result.error);
        return;
      }
      setBookingOpen(false);
      setTab("upcoming");
      onNotice(`${bookForm.title} booked with ${tutor.name} for ${formatLessonDate(bookForm.date)} at ${bookForm.time}.`);
    } finally {
      setBusy(null);
    }
  }

  function openReschedule(lesson: StudentLesson) {
    if (hasLessonStarted(lesson)) {
      onNotice("This lesson has already started, so it can no longer be moved. Contact your school if you need help.");
      return;
    }
    const date = lesson.date >= todayISO() ? lesson.date : isoDaysFromNow(1);
    const slots = availableSlotsFor(lesson.tutorId, date, lesson.id);
    setRescheduleForm({ date, time: slots.some((slot) => slot.time === lesson.time) ? lesson.time : slots[0]?.time ?? "" });
    setRescheduleTarget(lesson);
  }

  function handleRescheduleDate(date: string) {
    if (!rescheduleTarget) return;
    const slots = availableSlotsFor(rescheduleTarget.tutorId, date, rescheduleTarget.id);
    setRescheduleForm((current) => ({
      ...current,
      date,
      time: slots.some((slot) => slot.time === current.time) ? current.time : slots[0]?.time ?? "",
    }));
  }

  async function submitReschedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!rescheduleTarget || busy) return;
    if (hasLessonStarted(rescheduleTarget)) {
      setRescheduleTarget(null);
      onNotice("This lesson has already started and can no longer be moved.");
      return;
    }
    if (!rescheduleForm.date || rescheduleForm.date < todayISO()) {
      onNotice("Choose a valid future date for the reschedule.");
      return;
    }
    if (!rescheduleForm.time || !rescheduleSlots.some((slot) => slot.time === rescheduleForm.time)) {
      onNotice("Choose an open 25-minute slot for the reschedule.");
      return;
    }
    setBusy("reschedule");
    try {
      const result = await onRescheduleLesson(rescheduleTarget.id, rescheduleForm.date, rescheduleForm.time);
      if (!result.ok) {
        onNotice(result.error);
        return;
      }
      setRescheduleTarget(null);
      setSelectedLesson(null);
      onNotice(`Lesson rescheduled to ${formatLessonDate(rescheduleForm.date)} at ${rescheduleForm.time}.`);
    } finally {
      setBusy(null);
    }
  }

  async function submitCancel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cancelTarget || busy) return;
    if (hasLessonStarted(cancelTarget)) {
      setCancelTarget(null);
      onNotice("This lesson has already started and can no longer be cancelled.");
      return;
    }
    setBusy("cancel");
    try {
      const result = await onCancelLesson(cancelTarget.id, cancelReason.trim() || "Cancelled by student");
      if (!result.ok) {
        onNotice(result.error);
        return;
      }
      setCancelTarget(null);
      setSelectedLesson(null);
      setTab("cancelled");
      onNotice(result.value.refunded ? "Lesson cancelled. Your lesson credit has been returned." : "Lesson cancelled. Cancellations within 24 hours of the start are not refunded.");
    } finally {
      setBusy(null);
    }
  }

  async function rebook(lesson: StudentLesson) {
    if (!lesson.tutorId) {
      onNotice("This lesson's teacher is no longer available to rebook.");
      return;
    }
    const schedule = getTutorSchedule(lesson.tutorId);
    const slot = findNextOpenSlot({
      closedSlots: schedule.closedSlots,
      openedSlots: schedule.openedSlots,
      lessons: schedule.lessons,
      fromDate: isoDaysFromNow(1),
    });
    if (!slot) {
      onNotice("No open 25-minute slots in the next two weeks. Try another tutor.");
      return;
    }
    const result = await onRebookLesson(lesson.id, slot.date, slot.time);
    if (!result.ok) {
      onNotice(result.error);
      return;
    }
    const next = result.value;
    setSelectedLesson(null);
    setTab("upcoming");
    onNotice(`${lesson.title} rebooked with ${lesson.tutor} for ${formatLessonDate(next.date)} at ${next.time}.`);
  }

  const selectedStarted = selectedLesson ? ready && hasLessonStarted(selectedLesson, now) : false;
  const selectedPhase = selectedLesson ? lessonPhase(selectedLesson, now) : undefined;

  return <div className={`role-workspace student-page${compact ? " is-compact" : ""}`}>
    <section className="page-heading student-page-heading">
      <div><p className="eyebrow">MY LESSONS</p><h1>Lessons & schedule</h1><p className="subheading">Review upcoming sessions, open lesson reports, and manage your calendar.</p></div>
      <div className="page-heading-actions">
        <button type="button" className="secondary-button" onClick={() => onNotice("Your calendar is synced with your local timezone.")}><Icon name="globe" size={16} /> Timezone synced</button>
        <button type="button" className="primary-button" onClick={openBooking}><Icon name="plus" size={16} /> Book a lesson</button>
      </div>
    </section>

    <section className="student-lessons-summary">
      <article className="student-summary-card"><span className="metric-icon blue"><Icon name="calendar" /></span><div><span>UPCOMING</span><strong>{counts.upcoming}</strong></div></article>
      <article className="student-summary-card"><span className="metric-icon green"><Icon name="check" /></span><div><span>COMPLETED</span><strong>{counts.completed}</strong></div></article>
      <article className="student-summary-card"><span className="metric-icon violet"><Icon name="clock" /></span><div><span>LESSON CREDITS</span><strong>{creditHours.toFixed(1)} <em>credits</em></strong></div></article>
      <article className="student-summary-card"><span className="metric-icon orange"><Icon name="award" /></span><div><span>ATTENDANCE</span><strong>96%</strong></div></article>
    </section>

    <section className="panel student-panel student-lesson-panel">
      <div className="student-tabbar" role="tablist" aria-label="Lesson status">
        {tabs.map((item) => <button type="button" role="tab" aria-selected={tab === item.key} className={`student-tab ${tab === item.key ? "active" : ""}`} key={item.key} onClick={() => setTab(item.key)}>
          {item.label}<span>{counts[item.key]}</span>
        </button>)}
      </div>
      <div className="student-filterbar">
        <label className="student-search"><Icon name="search" size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search lessons, tutors, or skills…" aria-label="Search lessons" /></label>
        <label className="student-select"><Icon name="filter" size={15} /><select value={tutorFilter} onChange={(event) => setTutorFilter(event.target.value)} aria-label="Filter by tutor"><option value="all">All tutors</option>{tutors.map((tutor) => <option value={tutor} key={tutor}>{tutor}</option>)}</select></label>
        <span className="student-filter-count">Showing {filtered.length} of {counts[tab]} {tab} lessons</span>
      </div>

      <div className="student-lesson-list">
        {filtered.map((lesson) => {
          const started = ready && hasLessonStarted(lesson, now);
          const phase = lessonPhase(lesson, now);
          return <article className={`student-lesson-item status-${lesson.status}`} key={lesson.id}>
            <button type="button" className="lesson-card-main" onClick={() => setSelectedLesson(lesson)}>
              <div className="lesson-date-block"><strong>{formatLessonDate(lesson.date)}</strong><span>{formatLessonTime(lesson.time, lesson.endTime, timeOptions)}</span></div>
              <div className={`avatar avatar-${lesson.tutorColor}`}>{lesson.tutorInitials}</div>
              <div className="lesson-card-copy">
                <div className="lesson-card-title">
                  <strong>{lesson.title}</strong>
                  {lesson.roomCode && <span className="lesson-room">{lesson.roomCode}</span>}
                  {lesson.status === "upcoming" && started && <span className={`student-timing-chip ${phase}`}>{phase === "live" ? "In progress" : "Past"}</span>}
                  {lesson.status !== "cancelled" && decisionsByLesson.get(lesson.id)?.[0]?.status === "rejected" && <span className="student-decision-chip">Cancellation declined</span>}
                </div>
                <small>{lesson.tutor}</small>
                <div className="lesson-tags">{lesson.focus.map((focus) => <span key={focus}>{focus}</span>)}</div>
              </div>
            </button>
            <div className="lesson-card-actions">
              {lesson.status === "upcoming" && <>
                {canJoinLesson(lesson, now)
                  ? <JoinMeetingButton meetingUrl={lesson.meetingUrl} onUnavailable={() => onNotice(missingMeetingNotice(lesson))} />
                  : <button type="button" className="secondary-button compact-button" onClick={() => setSelectedLesson(lesson)}><Icon name="file" size={14} /> View</button>}
                {!started && <>
                  <button type="button" className="icon-text-button" onClick={() => openReschedule(lesson)}><Icon name="calendar" size={14} /> Reschedule</button>
                  <button type="button" className="icon-text-button danger-text" onClick={() => { setCancelReason("Schedule conflict"); setCancelTarget(lesson); }}><Icon name="x" size={14} /> Cancel</button>
                </>}
              </>}
              {lesson.status === "completed" && <>
                <button type="button" className="secondary-button compact-button" onClick={() => setSelectedLesson(lesson)}><Icon name="file" size={14} /> View report</button>
                {lesson.attendance !== "no-show" && !lesson.ratings?.some((rating) => rating.from === "student") && <button type="button" className="icon-text-button lesson-rate-button" onClick={() => setSelectedLesson(lesson)}><Icon name="star" size={14} /> Rate</button>}
                <AsyncButton className="icon-text-button" pendingLabel="Rebooking…" onAction={() => rebook(lesson)}><Icon name="repeat" size={14} /> Rebook</AsyncButton>
              </>}
              {lesson.status === "cancelled" && <AsyncButton className="secondary-button compact-button" pendingLabel="Rebooking…" onAction={() => rebook(lesson)}><Icon name="repeat" size={14} /> Rebook lesson</AsyncButton>}
            </div>
          </article>;
        })}

        {filtered.length === 0 && <div className="student-empty-state">
          <div className="student-empty-icon"><Icon name={tab === "upcoming" ? "calendar" : tab === "completed" ? "check" : "clock"} size={22} /></div>
          <h3>No {tab} lessons found</h3>
          <p>{query || tutorFilter !== "all" ? "Try clearing your search or choosing another tutor." : tab === "upcoming" ? "Book a session to start building your week." : "Lessons will appear here after you complete or cancel them."}</p>
          {tab === "upcoming" && <button type="button" className="primary-button" onClick={openBooking}><Icon name="plus" size={15} /> Book a lesson</button>}
        </div>}
      </div>
    </section>

    {selectedLesson && <StudentModal eyebrow={selectedStarted ? (selectedPhase === "live" ? "IN PROGRESS" : "PAST LESSON") : selectedLesson.status.toUpperCase()} title={selectedLesson.title} description={`${selectedLesson.tutor} · ${formatLongDate(selectedLesson.date)} · ${formatLessonTime(selectedLesson.time, selectedLesson.endTime, timeOptions)}`} onClose={() => setSelectedLesson(null)} size="wide"
      footer={<>
        <button type="button" className="cancel-button" onClick={() => setSelectedLesson(null)}>Close</button>
        {selectedLesson.status === "upcoming" && <>
          {!selectedStarted && <button type="button" className="cancel-button" onClick={() => openReschedule(selectedLesson)}>Reschedule</button>}
          {!selectedStarted && <button type="button" className="danger-outline-button" onClick={() => { setCancelReason("Schedule conflict"); setCancelTarget(selectedLesson); }}>Cancel lesson</button>}
          {canJoinLesson(selectedLesson, now) && <JoinMeetingButton meetingUrl={selectedLesson.meetingUrl} className="primary-button" iconSize={15} onUnavailable={() => onNotice(missingMeetingNotice(selectedLesson))}>Join classroom</JoinMeetingButton>}
        </>}
        {selectedLesson.status === "completed" && <>
          <button type="button" className="secondary-button" onClick={() => onNotice("Lesson whiteboard opened.")}>Shared whiteboard</button>
          <button type="button" className="secondary-button" onClick={() => { downloadTextFile(`lumina-lesson-${selectedLesson.id}.txt`, lessonSummary(selectedLesson)); onNotice("Lesson summary downloaded."); }}>Download summary</button>
          <AsyncButton className="primary-button" pendingLabel="Rebooking…" onAction={() => rebook(selectedLesson)}>Rebook {selectedLesson.tutor.split(" ")[0]}</AsyncButton>
        </>}
        {selectedLesson.status === "cancelled" && <AsyncButton className="primary-button" pendingLabel="Rebooking…" onAction={() => rebook(selectedLesson)}>Rebook lesson</AsyncButton>}
      </>}>
      <div className="lesson-detail-grid">
        <div><span className="lesson-detail-icon"><Icon name="user" size={15} /></span><span className="lesson-detail-copy"><span className="eyebrow">TUTOR</span><strong>{selectedLesson.tutor}</strong></span></div>
        <div><span className="lesson-detail-icon"><Icon name="calendar" size={15} /></span><span className="lesson-detail-copy"><span className="eyebrow">DATE</span><strong>{formatLessonDate(selectedLesson.date)}</strong></span></div>
        <div><span className="lesson-detail-icon"><Icon name="clock" size={15} /></span><span className="lesson-detail-copy"><span className="eyebrow">TIME</span><strong>{formatLessonTime(selectedLesson.time, selectedLesson.endTime, timeOptions)}</strong></span></div>
        <div><span className="lesson-detail-icon"><Icon name="video" size={15} /></span><span className="lesson-detail-copy"><span className="eyebrow">ROOM</span><strong>{selectedLesson.roomCode ?? "Not assigned"}</strong></span></div>
      </div>
      {selectedLesson.status === "upcoming" && selectedStarted && <div className="lesson-callout warning">
        <Icon name="clock" size={16} />
        <div><strong>{selectedPhase === "live" ? "This lesson is in progress" : "This lesson has already started"}</strong><p>Cancelling or rescheduling is no longer available. Contact your school if you need help.</p></div>
      </div>}
      <div className="lesson-detail-section"><span className="eyebrow">FOCUS</span><div className="lesson-tags">{selectedLesson.focus.map((focus) => <span key={focus}>{focus}</span>)}</div></div>
      {selectedLesson.notes && <div className="lesson-detail-section"><span className="eyebrow">LESSON NOTES</span><p>{selectedLesson.notes}</p></div>}
      {(() => {
        // Read the live lesson so newly attached materials show without reopening the dialog.
        const materials = (lessons.find((lesson) => lesson.id === selectedLesson.id) ?? selectedLesson).materials ?? [];
        if (selectedLesson.status === "cancelled" || materials.length === 0) return null;
        return <div className="lesson-detail-section" data-testid="student-lesson-materials"><span className="eyebrow">LESSON MATERIALS</span>
          <div className="lesson-material-files">
            {materials.map((item) => <AsyncButton className="lesson-material-file" key={item.id} onAction={() => downloadMaterial(item)}>
              <Icon name="file" size={14} /><span>{item.title} · {item.category}</span><small>{formatSize(item.size)}</small><Icon name="download" size={14} />
            </AsyncButton>)}
          </div>
        </div>;
      })()}
      {selectedLesson.homework && <div className="lesson-callout"><Icon name="book" size={16} /><div><strong>Prepare before class</strong><p>{selectedLesson.homework}</p></div></div>}
      {selectedLesson.status === "completed" && <>
        {selectedLesson.scores && <div className="report-scores">{selectedLesson.scores.map((score) => <div key={score.label}><strong>{score.value.toFixed(1)}<em>/5.0</em></strong><span>{score.label}</span></div>)}</div>}
        {selectedLesson.feedback && <div className="lesson-detail-section"><span className="eyebrow">TEACHER FEEDBACK</span><blockquote>{selectedLesson.feedback}</blockquote></div>}
        {/* Read the live lesson so a new rating shows immediately. */}
        <LessonRating lesson={lessons.find((lesson) => lesson.id === selectedLesson.id) ?? selectedLesson} onRate={onRateLesson} onNotice={onNotice} />
        {selectedLesson.corrections && selectedLesson.corrections.length > 0 && <div className="lesson-detail-section"><span className="eyebrow">TARGET CORRECTIONS</span><div className="correction-list">{selectedLesson.corrections.map((item) => <span key={item.from}><s>{item.from}</s> → <strong>{item.to}</strong></span>)}</div></div>}
      </>}
      {selectedLesson.status === "cancelled" && <div className="lesson-callout warning"><Icon name="clock" size={16} /><div><strong>Cancellation note</strong><p>{selectedLesson.cancelReason ?? "This lesson was cancelled."}</p></div></div>}
      {(decisionsByLesson.get(selectedLesson.id) ?? []).length > 0 && <div className="lesson-detail-section student-decision-history" data-testid="student-lesson-decisions">
        <span className="eyebrow">CANCELLATION REQUESTS</span>
        {(decisionsByLesson.get(selectedLesson.id) ?? []).map((decision) => <div className={`lesson-callout ${decision.status === "approved" ? "" : "warning"}`} key={decision.id}>
          <Icon name={decision.status === "approved" ? "check" : "x"} size={16} />
          <div>
            <strong>{SCHOOL_LABEL} {decision.status === "approved" ? "approved" : "declined"} this on {formatDecisionDate(decision.decidedAt)}</strong>
            <p>Reason: {decision.reason}</p>
            {decision.reviewNote && <p>Note: {decision.reviewNote}</p>}
            {decision.status === "rejected" && selectedLesson.status !== "cancelled" && <p>Your lesson goes ahead as scheduled.</p>}
          </div>
        </div>)}
      </div>}
    </StudentModal>}

    {bookingOpen && <StudentModal eyebrow="SCHEDULE A SESSION" title="Book a lesson" description="Pick a tutor, date, and one of the open 25-minute slots." onClose={() => setBookingOpen(false)}
      footer={<><button type="button" className="cancel-button" onClick={() => setBookingOpen(false)} disabled={busy === "book"}>Cancel</button><button type="submit" form="book-lesson-form" className="primary-button" disabled={!bookForm.time || bookingSlots.length === 0 || busy === "book"} aria-busy={busy === "book" || undefined}>{busy === "book" ? <><Spinner />Booking…</> : <><Icon name="calendarAdd" size={15} /> Confirm booking</>}</button></>}>
      <form id="book-lesson-form" className="student-form-grid" onSubmit={submitBooking}>
        <label>Tutor<select value={bookForm.tutor} onChange={(event) => handleBookingTutor(event.target.value)}>{bookableTutors.map((tutor) => <option value={tutor.id} key={tutor.id}>{tutor.name} — {tutor.specialty}</option>)}</select></label>
        <label>Lesson focus<select value={bookForm.title} onChange={(event) => setBookForm({ ...bookForm, title: event.target.value })}>{focusOptions.map((focus) => <option value={focus} key={focus}>{focus}</option>)}</select></label>
        <label>Date<input type="date" min={todayISO()} value={bookForm.date} onChange={(event) => handleBookingDate(event.target.value)} required /></label>
        <div className="student-slot-field full-field">
          <span>Start time · 25-minute slots</span>
          <div className="student-slot-grid">
            {bookingSlots.map((slot) => <button type="button" className={`student-slot-button ${bookForm.time === slot.time ? "selected" : ""}`} key={slot.time} onClick={() => setBookForm({ ...bookForm, time: slot.time })}>
              <strong>{slot.time}</strong><small>to {slot.endTime}</small>
            </button>)}
          </div>
          {bookingSlots.length === 0 && <p className="student-slot-empty">No open slots for this tutor and date. Try another date.</p>}
        </div>
        <label className="full-field">Notes for your tutor<textarea rows={3} value={bookForm.notes} onChange={(event) => setBookForm({ ...bookForm, notes: event.target.value })} placeholder="What would you like to focus on?" /></label>
        <div className="booking-summary full-field"><Icon name="clock" size={16} /><span>{formatLessonDate(bookForm.date)} · {bookForm.time ? `${bookForm.time}–${bookingSlots.find((slot) => slot.time === bookForm.time)?.endTime ?? ""}` : "Choose an open slot"} · 25 minutes</span></div>
      </form>
    </StudentModal>}

    {rescheduleTarget && <StudentModal eyebrow="RESCHEDULE" title={`Move ${rescheduleTarget.title}`} description={`Currently ${formatLessonDate(rescheduleTarget.date)} at ${rescheduleTarget.time} with ${rescheduleTarget.tutor}.`} onClose={() => setRescheduleTarget(null)}
      footer={<><button type="button" className="cancel-button" onClick={() => setRescheduleTarget(null)} disabled={busy === "reschedule"}>Keep current time</button><button type="submit" form="reschedule-form" className="primary-button" disabled={!rescheduleForm.time || rescheduleSlots.length === 0 || busy === "reschedule"} aria-busy={busy === "reschedule" || undefined}>{busy === "reschedule" ? <><Spinner />Saving…</> : "Save new time"}</button></>}>
      <form id="reschedule-form" className="student-form-grid" onSubmit={submitReschedule}>
        <label>New date<input type="date" min={todayISO()} value={rescheduleForm.date} onChange={(event) => handleRescheduleDate(event.target.value)} required /></label>
        <div className="student-slot-field full-field">
          <span>New start time · 25-minute slots</span>
          <div className="student-slot-grid">
            {rescheduleSlots.map((slot) => <button type="button" className={`student-slot-button ${rescheduleForm.time === slot.time ? "selected" : ""}`} key={slot.time} onClick={() => setRescheduleForm({ ...rescheduleForm, time: slot.time })}>
              <strong>{slot.time}</strong><small>to {slot.endTime}</small>
            </button>)}
          </div>
          {rescheduleSlots.length === 0 && <p className="student-slot-empty">No open slots for this tutor and date. Try another date.</p>}
        </div>
        <div className="booking-summary full-field"><Icon name="clock" size={16} /><span>{formatLessonDate(rescheduleForm.date)} · {rescheduleForm.time ? `${rescheduleForm.time}–${rescheduleSlots.find((slot) => slot.time === rescheduleForm.time)?.endTime ?? ""}` : "Choose an open slot"} · 25 minutes</span></div>
      </form>
    </StudentModal>}

    {cancelTarget && <StudentModal eyebrow="CANCEL LESSON" title={`Cancel ${cancelTarget.title}?`} description="Your lesson credit will be returned to your wallet. You can rebook at any time." onClose={() => setCancelTarget(null)}
      footer={<><button type="button" className="cancel-button" onClick={() => setCancelTarget(null)} disabled={busy === "cancel"}>Keep lesson</button><button type="submit" form="cancel-form" className="danger-button" disabled={busy === "cancel"} aria-busy={busy === "cancel" || undefined}>{busy === "cancel" ? <><Spinner />Cancelling…</> : "Cancel lesson"}</button></>}>
      <form id="cancel-form" onSubmit={submitCancel}>
        <label className="student-field">Reason<select value={cancelReason} onChange={(event) => setCancelReason(event.target.value)}><option>Schedule conflict</option><option>Feeling unwell</option><option>Need to prepare more</option><option>Technical issue</option><option>Other</option></select></label>
        <div className="lesson-callout warning"><Icon name="clock" size={16} /><div><strong>Late cancellation policy</strong><p>Cancel at least 4 hours before the lesson to keep your credit. This demo always returns the credit.</p></div></div>
      </form>
    </StudentModal>}
  </div>;
}
