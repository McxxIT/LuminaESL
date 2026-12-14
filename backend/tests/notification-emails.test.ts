import { describe, expect, it } from "vitest";
import {
  renderNewBookingEmail,
  renderReminderEmail,
  renderWeeklySummaryEmail,
  sanitizeEmailText,
} from "../src/lib/notification-emails";
import { DEFAULT_SCHOOL_NAME } from "../src/lib/branding";

const lesson = {
  title: "Business English",
  date: "2026-12-16",
  time: "08:00",
  endTime: "08:25",
  teacherName: "Alex Johnson",
  studentName: "Mia Chen",
  meetingUrl: "https://meet.example.com/lesson/abc",
};

describe("renderReminderEmail", () => {
  it("addresses the recipient, names the counterpart, and includes the join link", () => {
    const email = renderReminderEmail({
      name: "Mia Chen",
      role: "student",
      schoolName: DEFAULT_SCHOOL_NAME,
      lesson,
      hoursUntil: 24,
    });

    expect(email.subject).toContain("Business English");
    expect(email.subject).toContain("24 hours");
    expect(email.text).toContain("Hello Mia Chen,");
    expect(email.text).toContain("Alex Johnson");
    expect(email.text).toContain("https://meet.example.com/lesson/abc");
    expect(email.html).toContain('<a href="https://meet.example.com/lesson/abc">');
  });

  it("omits non-http join links and escapes HTML in titles and names", () => {
    const email = renderReminderEmail({
      name: "Mia <script>",
      role: "teacher",
      schoolName: "Lumina & Co",
      lesson: {
        ...lesson,
        title: '<img src=x onerror="alert(1)">',
        meetingUrl: "javascript:alert(1)",
        studentName: "Evil <b>",
      },
      hoursUntil: 1,
    });

    expect(email.text).not.toContain("javascript:");
    expect(email.html).not.toContain("<img");
    expect(email.html).not.toContain("<script>");
    expect(email.html).toContain("&lt;img");
    expect(email.html).toContain("Lumina &amp; Co");
    expect(email.text).toContain("Open the lesson in the workspace to join.");
  });

  it("sanitizes free text for one line and a reasonable cap", () => {
    expect(sanitizeEmailText("  line\none  ")).toBe("line one");
    expect(sanitizeEmailText("\u0000\u0007")).toBe("Lesson");
    expect(sanitizeEmailText("x".repeat(400))).toHaveLength(120);
  });
});

describe("renderNewBookingEmail", () => {
  it("tells the teacher who booked and when", () => {
    const email = renderNewBookingEmail({
      name: "Alex Johnson",
      schoolName: DEFAULT_SCHOOL_NAME,
      lesson,
    });
    expect(email.subject).toBe("New booking: Business English");
    expect(email.text).toContain("booked with Mia Chen");
    expect(email.text).toContain("2026-12-16 08:00–08:25");
  });
});

describe("renderWeeklySummaryEmail", () => {
  it("shows a student's completed/upcoming lessons and credits left", () => {
    const email = renderWeeklySummaryEmail({
      name: "Mia Chen",
      role: "student",
      schoolName: DEFAULT_SCHOOL_NAME,
      completed: 3,
      upcoming: 2,
      creditsLeft: 8,
    });
    expect(email.text).toContain("Lessons completed last week: 3");
    expect(email.text).toContain("Lessons coming up: 2");
    expect(email.text).toContain("Lesson credits left: 8");
    expect(email.text).not.toContain("rating");
  });

  it("shows a teacher's absences and average rating", () => {
    const email = renderWeeklySummaryEmail({
      name: "Alex Johnson",
      role: "teacher",
      schoolName: DEFAULT_SCHOOL_NAME,
      completed: 4,
      absences: 1,
      averageRating: 4.5,
    });
    expect(email.text).toContain("Lessons completed last week: 4");
    expect(email.text).toContain("Absences reported last week: 1");
    expect(email.text).toContain("Average rating last week: 4.5");
  });

  it("says not rated yet when there are no ratings", () => {
    const email = renderWeeklySummaryEmail({
      name: "Alex Johnson",
      role: "teacher",
      schoolName: DEFAULT_SCHOOL_NAME,
      completed: 0,
      averageRating: null,
    });
    expect(email.text).toContain("Average rating last week: not rated yet");
  });
});
