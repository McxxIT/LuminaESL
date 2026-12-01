"use client";

import { useCallback, useState, type FormEvent } from "react";
import Icon from "../Icon";
import Modal from "../shared/Modal";
import Spinner from "../shared/Spinner";
import { teacherFocusOptions } from "../../lib/data";
import { useSchool } from "../../lib/hooks/useSchool";
import { creditBalance, enrollmentsForStudent, openSlotsForTeacher, studentsForUser, type SchoolData, type SchoolUser } from "../../lib/school";
import { bookLessonOnBehalf, LESSON_CREDIT_HOURS } from "../../lib/school/services";
import { formatLessonDate, todayISO } from "../../lib/student";

export type BookingDraft = { teacherId: string; date: string; time: string };

/** Book an open slot for a student. Students enrolled with the chosen teacher are listed first. */
export default function ManagerBookOnBehalfModal({ user, initial, teachers, onBooked, onClose }: {
  user: SchoolUser;
  initial: BookingDraft;
  teachers: SchoolUser[];
  onBooked: (message: string) => void;
  onClose: () => void;
}) {
  const [teacherId, setTeacherId] = useState(initial.teacherId);
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time);
  const [title, setTitle] = useState(teacherFocusOptions[0]);
  const [studentId, setStudentId] = useState("");
  const [error, setError] = useState("");
  const [booking, setBooking] = useState(false);

  const select = useCallback((data: SchoolData) => {
    const students = studentsForUser(data, user).filter((student) => student.status === "active").map((student) => ({
      student,
      enrolledHere: enrollmentsForStudent(data, student.id).some((enrollment) => enrollment.status === "active" && enrollment.teacherId === teacherId),
      credits: creditBalance(data, student.id),
    })).sort((a, b) => Number(b.enrolledHere) - Number(a.enrolledHere) || a.student.name.localeCompare(b.student.name));
    return { students, slots: teacherId && date ? openSlotsForTeacher(data, teacherId, date) : [] };
  }, [user, teacherId, date]);
  const { students, slots } = useSchool(select);
  const chosenStudent = students.find((row) => row.student.id === studentId) ?? students[0];
  const chosenTime = slots.some((slot) => slot.time === time) ? time : slots[0]?.time ?? "";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (booking) return;
    if (!chosenStudent) return setError("No active students on your team.");
    if (!chosenTime) return setError("Choose a day with an open slot.");
    setBooking(true);
    setError("");
    try {
      const result = await bookLessonOnBehalf(user.id, { teacherId, studentId: chosenStudent.student.id, date, time: chosenTime, title, focus: [title.split(" ")[0], "Tutoring"] });
      if (!result.ok) return setError(result.error);
      onBooked(`${title} booked for ${chosenStudent.student.name} with ${teachers.find((teacher) => teacher.id === teacherId)?.name} on ${formatLessonDate(date)} at ${chosenTime}.`);
      onClose();
    } finally {
      setBooking(false);
    }
  }

  return <Modal eyebrow="BOOK ON BEHALF" title="Book a lesson for a student" description="Uses the student's credits and attaches the next plan from their course." onClose={onClose}
    footer={<><button type="button" className="cancel-button" onClick={onClose} disabled={booking}>Cancel</button><button type="submit" form="book-behalf-form" className="primary-button" disabled={!chosenTime || !chosenStudent || booking} aria-busy={booking || undefined}>{booking ? <><Spinner />Booking…</> : <><Icon name="calendarAdd" size={14} /> Book lesson</>}</button></>}>
    <form id="book-behalf-form" className="student-form-grid" onSubmit={submit} noValidate>
      <label>Teacher<select value={teacherId} onChange={(event) => setTeacherId(event.target.value)}>{teachers.filter((teacher) => teacher.status === "active").map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.name}</option>)}</select></label>
      <label>Student<select value={chosenStudent?.student.id ?? ""} onChange={(event) => setStudentId(event.target.value)}>
        {students.map((row) => <option key={row.student.id} value={row.student.id}>{row.student.name}{row.enrolledHere ? " (enrolled)" : ""}</option>)}
      </select></label>
      <label>Date<input type="date" min={todayISO()} value={date} onChange={(event) => setDate(event.target.value)} /></label>
      <label>Open slot<select value={chosenTime} onChange={(event) => setTime(event.target.value)} disabled={slots.length === 0}>
        {slots.map((slot) => <option key={slot.time} value={slot.time}>{slot.time}–{slot.endTime}</option>)}
        {slots.length === 0 && <option value="">No open slots this day</option>}
      </select></label>
      <label className="full-field">Lesson focus<select value={title} onChange={(event) => setTitle(event.target.value)}>{teacherFocusOptions.map((focus) => <option key={focus} value={focus}>{focus}</option>)}</select></label>
      {chosenStudent && <p className={`student-form-note full-field ${chosenStudent.credits < LESSON_CREDIT_HOURS ? "manager-low" : ""}`}>{chosenStudent.student.name} has {chosenStudent.credits.toFixed(2)} credits{chosenStudent.credits < LESSON_CREDIT_HOURS ? " (not enough for a lesson; add credits first)" : ""}.</p>}
      {error && <p className="form-error full-field" role="alert"><Icon name="x" size={14} /> {error}</p>}
    </form>
  </Modal>;
}
