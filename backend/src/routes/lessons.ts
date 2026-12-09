import type { FastifyPluginAsync } from "fastify";
import { alias } from "drizzle-orm/pg-core";
import { and, asc, eq, gte, inArray, lte, ne, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import {
  absences,
  creditEntries,
  enrollments,
  lessons,
  lessonPlans,
  ratings,
  settings,
  studentProfiles,
  slotOpenings,
  users,
} from "../db/schema.js";
import { logActivity } from "../lib/activity.js";
import { getCreditBalance, isLessonCharged, lockStudentCredits } from "../lib/credits.js";
import { resolveLessonDefaults } from "../lib/lesson-defaults.js";
import { attachMeetingRoom, detachMeetingRoom, meetingConfigFromEnv } from "../lib/meeting-rooms.js";
import {
  ACTIVE_LESSON_CONFLICT_MESSAGE,
  badRequest,
  conflict,
  forbidden,
  isActiveLessonSlotConflict,
  isUniqueViolation,
  notFound,
} from "../lib/errors.js";
import { parsePagination } from "../lib/pagination.js";
import { managerOwnsStudent, managerOwnsTeacher, managerTeam } from "../lib/scope.js";
import {
  addMinutes,
  hoursUntil,
  isSlotInPast,
  isValidClockTime,
  LESSON_MINUTES,
  slotStartDate,
} from "../lib/time.js";

const idParams = z.object({ id: z.string().uuid() });
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const timeSchema = z
  .string()
  .refine(isValidClockTime, "Time must be in HH:MM 24-hour format");
const rebookSchema = z.object({ date: dateSchema, time: timeSchema });

const listQuerySchema = z.object({
  from: dateSchema.optional(),
  to: dateSchema.optional(),
  teacherId: z.string().uuid().optional(),
  studentId: z.string().uuid().optional(),
  enrollmentId: z.string().uuid().optional(),
  status: z
    .enum(["scheduled", "live", "completed", "cancelled"])
    .optional(),
});

const scoreSchema = z.object({
  label: z.string().trim().min(1).max(120),
  value: z.number().min(0).max(100),
});

const correctionSchema = z.object({
  from: z.string().trim().min(1).max(300),
  to: z.string().trim().min(1).max(300),
});

const createLessonSchema = z.object({
  teacherId: z.string().uuid().optional(),
  studentId: z.string().uuid(),
  enrollmentId: z.string().uuid().nullish(),
  date: dateSchema,
  time: timeSchema,
  title: z.string().trim().min(1).max(200),
  focus: z.array(z.string().trim().min(1).max(160)).max(30).optional(),
  roomCode: z.string().trim().max(40).optional(),
  lessonPlanId: z.string().uuid().nullish(),
});

const updateLessonSchema = z.object({
  date: dateSchema.optional(),
  time: timeSchema.optional(),
  title: z.string().trim().min(1).max(200).optional(),
  focus: z.array(z.string().trim().min(1).max(160)).max(30).optional(),
  status: z
    .enum(["scheduled", "live", "completed", "cancelled"])
    .optional(),
  roomCode: z.string().trim().max(40).nullable().optional(),
  notes: z.string().trim().max(8000).nullable().optional(),
  homework: z.string().trim().max(8000).nullable().optional(),
  attendance: z.enum(["attended", "no-show"]).nullable().optional(),
  feedback: z.string().trim().max(8000).nullable().optional(),
  scores: z.array(scoreSchema).max(30).optional(),
  corrections: z.array(correctionSchema).max(100).optional(),
  cancelReason: z.string().trim().max(1000).nullable().optional(),
  lessonPlanId: z.string().uuid().nullable().optional(),
});

const completeLessonSchema = z.object({
  attendance: z.enum(["attended", "no-show"]),
  notes: z.string().trim().max(8000).optional(),
  homework: z.string().trim().max(8000).optional(),
  feedback: z.string().trim().max(8000).optional(),
  scores: z.array(scoreSchema).max(30).optional(),
  corrections: z.array(correctionSchema).max(100).optional(),
});

const rateSchema = z.object({
  score: z.number().int().min(1).max(5),
  comment: z.string().trim().max(2000).optional(),
  from: z.enum(["student", "parent"]).optional(),
});

const cancelSchema = z.object({
  reason: z.string().trim().max(1000).optional(),
});

const absenceSchema = z.object({
  note: z.string().trim().min(5).max(2000),
});

const teacherUser = alias(users, "teacher_user");
const studentUser = alias(users, "student_user");

const lessonColumns = {
  id: lessons.id,
  enrollmentId: lessons.enrollmentId,
  teacherId: lessons.teacherId,
  studentId: lessons.studentId,
  date: lessons.date,
  time: lessons.time,
  endTime: lessons.endTime,
  title: lessons.title,
  focus: lessons.focus,
  status: lessons.status,
  roomCode: lessons.roomCode,
  meetingUrl: lessons.meetingUrl,
  meetingProvider: lessons.meetingProvider,
  externalRoomId: lessons.externalRoomId,
  lessonPlanId: lessons.lessonPlanId,
  planAttachedBy: lessons.planAttachedBy,
  planAttachedAt: lessons.planAttachedAt,
  notes: lessons.notes,
  homework: lessons.homework,
  attendance: lessons.attendance,
  feedback: lessons.feedback,
  scores: lessons.scores,
  corrections: lessons.corrections,
  cancelReason: lessons.cancelReason,
  createdBy: lessons.createdBy,
  createdAt: lessons.createdAt,
  updatedAt: lessons.updatedAt,
  teacherName: teacherUser.name,
  studentName: studentUser.name,
};

export const lessonRoutes: FastifyPluginAsync = async (app) => {
  app.get(
    "/",
    { preHandler: app.authenticate },
    async (request) => {
      const query = listQuerySchema.parse(request.query);
      const { limit, offset } = parsePagination(request.query);
      const conditions: SQL[] = [];

      if (query.from) conditions.push(gte(lessons.date, query.from));
      if (query.to) conditions.push(lte(lessons.date, query.to));
      if (query.teacherId) {
        conditions.push(eq(lessons.teacherId, query.teacherId));
      }
      if (query.studentId) {
        conditions.push(eq(lessons.studentId, query.studentId));
      }
      if (query.enrollmentId) {
        conditions.push(eq(lessons.enrollmentId, query.enrollmentId));
      }
      if (query.status) conditions.push(eq(lessons.status, query.status));

      if (request.user.role === "student") {
        conditions.push(eq(lessons.studentId, request.user.sub));
      } else if (request.user.role === "teacher") {
        conditions.push(eq(lessons.teacherId, request.user.sub));
      } else if (request.user.role === "manager") {
        const team = await managerTeam(app.db, request.user.sub);
        conditions.push(
          team.teacherIds.length
            ? inArray(lessons.teacherId, team.teacherIds)
            : sql`false`,
        );
      }

      const where = conditions.length ? and(...conditions) : undefined;

      const items = await app.db
        .select(lessonColumns)
        .from(lessons)
        .innerJoin(teacherUser, eq(teacherUser.id, lessons.teacherId))
        .innerJoin(studentUser, eq(studentUser.id, lessons.studentId))
        .where(where)
        .orderBy(asc(lessons.date), asc(lessons.time))
        .limit(limit)
        .offset(offset);

      const [totalRow] = await app.db
        .select({ value: sql<number>`count(*)::int` })
        .from(lessons)
        .where(where);

      return {
        items,
        total: totalRow?.value ?? 0,
        limit,
        offset,
      };
    },
  );

  app.get(
    "/:id",
    { preHandler: app.authenticate },
    async (request) => {
      const { id } = idParams.parse(request.params);

      const [lesson] = await app.db
        .select(lessonColumns)
        .from(lessons)
        .innerJoin(teacherUser, eq(teacherUser.id, lessons.teacherId))
        .innerJoin(studentUser, eq(studentUser.id, lessons.studentId))
        .where(eq(lessons.id, id))
        .limit(1);
      if (!lesson) throw notFound("Lesson not found");

      if (
        request.user.role === "student" &&
        lesson.studentId !== request.user.sub
      ) {
        throw forbidden();
      }
      if (
        request.user.role === "teacher" &&
        lesson.teacherId !== request.user.sub
      ) {
        throw forbidden();
      }
      if (
        request.user.role === "manager" &&
        !(await managerOwnsTeacher(app.db, request.user.sub, lesson.teacherId))
      ) {
        throw forbidden();
      }

      const lessonRatings = await app.db
        .select()
        .from(ratings)
        .where(eq(ratings.lessonId, id));

      return { ...lesson, ratings: lessonRatings };
    },
  );

  app.post(
    "/",
    { preHandler: app.requireRole(["admin", "manager", "teacher"]) },
    async (request, reply) => {
      const body = createLessonSchema.parse(request.body);

      const teacherId =
        request.user.role === "teacher"
          ? request.user.sub
          : body.teacherId;
      if (!teacherId) throw badRequest("teacherId is required");
      if (
        request.user.role === "manager" &&
        !(await managerOwnsTeacher(app.db, request.user.sub, teacherId))
      ) {
        throw forbidden("This teacher is not on your team");
      }
      if (isSlotInPast(body.date, body.time)) {
        throw badRequest("That time has already passed. Choose a future slot");
      }

      const [teacher] = await app.db
        .select({ id: users.id, role: users.role })
        .from(users)
        .where(eq(users.id, teacherId))
        .limit(1);
      if (!teacher || teacher.role !== "teacher") {
        throw badRequest("teacherId must belong to a teacher");
      }

      const [student] = await app.db
        .select({ id: users.id, role: users.role })
        .from(users)
        .where(eq(users.id, body.studentId))
        .limit(1);
      if (!student || student.role !== "student") {
        throw badRequest("studentId must belong to a student");
      }
      if (
        request.user.role === "manager" &&
        !(await managerOwnsStudent(app.db, request.user.sub, body.studentId))
      ) {
        throw forbidden("This student is not on your team");
      }

      let lesson: typeof lessons.$inferSelect;
      try {
        lesson = await app.db.transaction(async (tx) => {
          await lockStudentCredits(tx, body.studentId);
          // Debit one credit like the browser scheduling paths, so a cancellation only refunds
          // a lesson that was actually paid for.
          const balance = await getCreditBalance(tx, body.studentId);
          if (balance < 1) throw badRequest("The student does not have enough credits");
          // Omitted enrichment fields are filled like a booking; explicit values win.
          const defaults = await resolveLessonDefaults(tx, {
            teacherId,
            studentId: body.studentId,
            actorId: request.user.sub,
          });
          const planDefaulted = body.lessonPlanId === undefined;
          const lessonPlanId = planDefaulted
            ? defaults.lessonPlanId
            : (body.lessonPlanId ?? null);
          const [row] = await tx
            .insert(lessons)
            .values({
              teacherId,
              studentId: body.studentId,
              enrollmentId:
                body.enrollmentId === undefined
                  ? defaults.enrollmentId
                  : body.enrollmentId,
              date: body.date,
              time: body.time,
              endTime: addMinutes(body.time, LESSON_MINUTES),
              title: body.title,
              focus: body.focus ?? [],
              roomCode: body.roomCode ?? defaults.roomCode,
              lessonPlanId,
              planAttachedBy: planDefaulted
                ? defaults.planAttachedBy
                : lessonPlanId
                  ? request.user.sub
                  : null,
              planAttachedAt: planDefaulted
                ? defaults.planAttachedAt
                : lessonPlanId
                  ? new Date()
                  : null,
              createdBy: request.user.sub,
            })
            .returning();
          if (!row) throw new Error("Failed to create lesson");

          await tx.insert(creditEntries).values({
            studentId: body.studentId,
            hours: -1,
            reason: "booking",
            description: `${row.title} lesson`,
            lessonId: row.id,
            actorId: request.user.sub,
          });

          await logActivity(tx, {
            actorId: request.user.sub,
            action: "lesson.booked",
            targetType: "lesson",
            targetId: row.id,
            summary: `Scheduled lesson "${row.title}" on ${row.date} at ${row.time}`,
          });
          return row;
        });
      } catch (error) {
        // The partial unique index is the concurrency authority. Its violation rolls the
        // lesson, booking debit, and activity back together.
        if (isActiveLessonSlotConflict(error)) {
          throw conflict(ACTIVE_LESSON_CONFLICT_MESSAGE);
        }
        throw error;
      }

      reply.status(201);

      // After the commit: a video provider outage must not roll back the lesson debit.
      const meeting = await attachMeetingRoom(app.db, {
        lesson,
        config: meetingConfigFromEnv(app.config),
        onError: (error) =>
          app.log.warn(
            { err: error, lessonId: lesson.id },
            "Could not create a meeting room for the lesson",
          ),
      });
      if (meeting) {
        lesson = {
          ...lesson,
          meetingUrl: meeting.meetingUrl,
          meetingProvider: meeting.provider,
          externalRoomId: meeting.externalRoomId,
        };
      }

      return lesson;
    },
  );

  app.patch(
    "/:id",
    { preHandler: app.requireRole(["admin", "manager", "teacher", "student"]) },
    async (request) => {
      const { id } = idParams.parse(request.params);
      const body = updateLessonSchema.parse(request.body);
      if (Object.keys(body).length === 0) {
        throw badRequest("No fields to update");
      }

      const [existing] = await app.db
        .select({
          teacherId: lessons.teacherId,
          studentId: lessons.studentId,
          status: lessons.status,
          date: lessons.date,
          time: lessons.time,
          endTime: lessons.endTime,
          meetingUrl: lessons.meetingUrl,
          meetingProvider: lessons.meetingProvider,
        })
        .from(lessons)
        .where(eq(lessons.id, id))
        .limit(1);
      if (!existing) throw notFound("Lesson not found");
      if (
        request.user.role === "teacher" &&
        existing.teacherId !== request.user.sub
      ) {
        throw forbidden();
      }
      if (
        request.user.role === "manager" &&
        !(await managerOwnsTeacher(app.db, request.user.sub, existing.teacherId))
      ) {
        throw forbidden();
      }
      // Moving a lesson onto an already-passed time is never valid, whatever the role.
      const targetDate = body.date ?? existing.date;
      const targetTime = body.time ?? existing.time;
      if (
        (targetDate !== existing.date || targetTime !== existing.time) &&
        isSlotInPast(targetDate, targetTime)
      ) {
        throw badRequest("That time has already passed. Choose a future slot");
      }
      if (request.user.role === "student") {
        if (existing.studentId !== request.user.sub) throw forbidden();
        const rescheduleOnly =
          Object.keys(body).every((key) => key === "date" || key === "time");
        if (!rescheduleOnly) {
          throw forbidden("Students can only reschedule their lessons");
        }
        if (existing.status !== "scheduled") {
          throw badRequest("Only upcoming lessons can be rescheduled");
        }
        const nextDate = body.date ?? existing.date;
        const nextTime = body.time ?? existing.time;
        const moved = nextDate !== existing.date || nextTime !== existing.time;
        if (moved) {
          const [slot] = await app.db
            .select({ id: slotOpenings.id })
            .from(slotOpenings)
            .where(
              and(
                eq(slotOpenings.teacherId, existing.teacherId),
                eq(slotOpenings.date, nextDate),
                eq(slotOpenings.time, nextTime),
              ),
            )
            .limit(1);
          if (!slot) throw badRequest("That time is not open for booking");
        }
      }

      let updated: typeof lessons.$inferSelect;
      try {
        updated = await app.db.transaction(async (tx) => {
          const [row] = await tx
            .update(lessons)
            .set({
              ...(body.date !== undefined && { date: body.date }),
              ...(body.time !== undefined && {
                time: body.time,
                endTime: addMinutes(body.time, LESSON_MINUTES),
              }),
              ...(body.title !== undefined && { title: body.title }),
              ...(body.focus !== undefined && { focus: body.focus }),
              ...(body.status !== undefined && { status: body.status }),
              ...(body.roomCode !== undefined && { roomCode: body.roomCode }),
              ...(body.notes !== undefined && { notes: body.notes }),
              ...(body.homework !== undefined && { homework: body.homework }),
              ...(body.attendance !== undefined && {
                attendance: body.attendance,
              }),
              ...(body.feedback !== undefined && { feedback: body.feedback }),
              ...(body.scores !== undefined && { scores: body.scores }),
              ...(body.corrections !== undefined && {
                corrections: body.corrections,
              }),
              ...(body.cancelReason !== undefined && {
                cancelReason: body.cancelReason,
              }),
              ...(body.lessonPlanId !== undefined &&
                (body.lessonPlanId
                  ? {
                      lessonPlanId: body.lessonPlanId,
                      planAttachedBy: request.user.sub,
                      planAttachedAt: new Date(),
                    }
                  : {
                      lessonPlanId: null,
                      planAttachedBy: null,
                      planAttachedAt: null,
                    })),
              updatedAt: new Date(),
            })
            .where(eq(lessons.id, id))
            .returning();
          if (!row) throw notFound("Lesson not found");

          if (row.date !== existing.date || row.time !== existing.time) {
            await logActivity(tx, {
              actorId: request.user.sub,
              action: "lesson.rescheduled",
              targetType: "lesson",
              targetId: row.id,
              summary: `Moved from ${existing.date} ${existing.time} to ${row.date} ${row.time}`,
            });
          }

          if (body.lessonPlanId !== undefined) {
            let summary = "Plan removed";
            if (body.lessonPlanId) {
              const [plan] = await tx
                .select({ title: lessonPlans.title })
                .from(lessonPlans)
                .where(eq(lessonPlans.id, body.lessonPlanId))
                .limit(1);
              summary = `Plan set to ${plan?.title ?? "a lesson plan"}`;
            }
            await logActivity(tx, {
              actorId: request.user.sub,
              action: "lesson.planChanged",
              targetType: "lesson",
              targetId: row.id,
              summary,
            });
          }

          return row;
        });
      } catch (error) {
        // Reschedule and status transitions are collision-checked by the same partial index
        // as create, so the update and its activity rows roll back together.
        if (isActiveLessonSlotConflict(error)) {
          throw conflict(ACTIVE_LESSON_CONFLICT_MESSAGE);
        }
        throw error;
      }

      // Lazily attach a link to lessons created before meeting rooms existed, and
      // regenerate a Daily room / move a Google Calendar event after a reschedule.
      const moved =
        updated.date !== existing.date || updated.time !== existing.time;
      const upcoming =
        slotStartDate(updated.date, updated.endTime).getTime() > Date.now();
      const needsRoom =
        updated.status !== "cancelled" &&
        upcoming &&
        (!updated.meetingUrl ||
          (moved &&
            (updated.meetingProvider === "daily" ||
              updated.meetingProvider === "google")));
      if (needsRoom) {
        const meeting = await attachMeetingRoom(app.db, {
          lesson: updated,
          config: meetingConfigFromEnv(app.config),
          replace: Boolean(updated.meetingUrl),
          onError: (error) =>
            app.log.warn(
              { err: error, lessonId: updated.id },
              "Could not attach a meeting room to the lesson",
            ),
        });
        if (meeting) {
          updated = {
            ...updated,
            meetingUrl: meeting.meetingUrl,
            meetingProvider: meeting.provider,
            externalRoomId: meeting.externalRoomId,
          };
        }
      }

      // Cancel means the Meet event should disappear from both calendars. A
      // provider failure is logged, never surfaced: the cancellation already
      // committed and must not be undone by a video-provider outage.
      if (existing.status !== "cancelled" && updated.status === "cancelled") {
        await detachMeetingRoom(app.db, {
          lesson: updated,
          config: meetingConfigFromEnv(app.config),
          onError: (error) =>
            app.log.warn(
              { err: error, lessonId: updated.id },
              "Could not remove the meeting room for the cancelled lesson",
            ),
        });
        updated = { ...updated, externalRoomId: null };
      }

      return updated;
    },
  );

  app.post(
    "/:id/rebook",
    { preHandler: app.requireRole(["admin", "manager", "student"]) },
    async (request, reply) => {
      const { id } = idParams.parse(request.params);
      const body = rebookSchema.parse(request.body);
      const [original] = await app.db.select().from(lessons).where(eq(lessons.id, id)).limit(1);
      if (!original) throw notFound("Lesson not found");
      if (request.user.role === "student" && original.studentId !== request.user.sub) throw forbidden();
      if (request.user.role === "manager" && !(await managerOwnsStudent(app.db, request.user.sub, original.studentId))) throw forbidden();
      // Any non-live original (scheduled, completed, cancelled) can be rebooked; a lesson in
      // progress cannot.
      if (original.status === "live") throw badRequest("A lesson in progress cannot be rebooked");
      // A rebook creates a new lesson, so its target must still be ahead of the clock.
      if (isSlotInPast(body.date, body.time)) {
        throw badRequest("That time has already passed. Choose a future slot");
      }

      let result: typeof lessons.$inferSelect;
      try {
        result = await app.db.transaction(async (tx) => {
          await lockStudentCredits(tx, original.studentId);
          const [slot] = await tx.select().from(slotOpenings).where(and(eq(slotOpenings.teacherId, original.teacherId), eq(slotOpenings.date, body.date), eq(slotOpenings.time, body.time))).limit(1);
          if (!slot) throw badRequest("That time is not open for booking");
          const balance = await getCreditBalance(tx, original.studentId);
          if (balance < 1) throw badRequest("The student does not have enough credits");
          // Enrich like a booking: the pair's active enrollment, the next lesson plan and a fresh
          // room code. With no active enrollment (or the course plans used up) the enrollment and
          // plan fields stay null exactly like POST /lessons; the room code is always fresh.
          const defaults = await resolveLessonDefaults(tx, {
            teacherId: original.teacherId,
            studentId: original.studentId,
            actorId: request.user.sub,
          });
          const [created] = await tx.insert(lessons).values({
            teacherId: original.teacherId, studentId: original.studentId, enrollmentId: defaults.enrollmentId,
            date: body.date, time: body.time, endTime: addMinutes(body.time, LESSON_MINUTES),
            title: original.title, focus: original.focus, roomCode: defaults.roomCode,
            lessonPlanId: defaults.lessonPlanId, planAttachedBy: defaults.planAttachedBy,
            planAttachedAt: defaults.planAttachedAt, createdBy: request.user.sub,
          }).returning();
          if (!created) throw new Error("Failed to rebook lesson");
          await tx.delete(slotOpenings).where(eq(slotOpenings.id, slot.id));
          await tx.insert(creditEntries).values({ studentId: original.studentId, hours: -1, reason: "booking", description: `${original.title} lesson`, lessonId: created.id, actorId: request.user.sub });
          await logActivity(tx, {
            actorId: request.user.sub,
            action: "lesson.booked",
            targetType: "lesson",
            targetId: created.id,
            summary: `${original.title} on ${body.date} at ${body.time}`,
          });
          return created;
        });
      } catch (error) {
        // A collision must roll back the slot claim and the new debit with the lesson insert.
        if (isActiveLessonSlotConflict(error)) {
          throw conflict(ACTIVE_LESSON_CONFLICT_MESSAGE);
        }
        throw error;
      }
      reply.status(201);

      const meeting = await attachMeetingRoom(app.db, {
        lesson: result,
        config: meetingConfigFromEnv(app.config),
        onError: (error) =>
          app.log.warn(
            { err: error, lessonId: result.id },
            "Could not create a meeting room for the rebooked lesson",
          ),
      });
      if (meeting) {
        result = {
          ...result,
          meetingUrl: meeting.meetingUrl,
          meetingProvider: meeting.provider,
          externalRoomId: meeting.externalRoomId,
        };
      }

      return result;
    },
  );

  app.post(
    "/:id/complete",
    { preHandler: app.requireRole(["admin", "manager", "teacher"]) },
    async (request) => {
      const { id } = idParams.parse(request.params);
      const body = completeLessonSchema.parse(request.body);

      const [existing] = await app.db
        .select({
          teacherId: lessons.teacherId,
          title: lessons.title,
          status: lessons.status,
          enrollmentId: lessons.enrollmentId,
          lessonPlanId: lessons.lessonPlanId,
        })
        .from(lessons)
        .where(eq(lessons.id, id))
        .limit(1);
      if (!existing) throw notFound("Lesson not found");
      if (
        request.user.role === "teacher" &&
        existing.teacherId !== request.user.sub
      ) {
        throw forbidden();
      }
      if (
        request.user.role === "manager" &&
        !(await managerOwnsTeacher(app.db, request.user.sub, existing.teacherId))
      ) {
        throw forbidden();
      }
      if (existing.status === "cancelled") {
        throw conflict("A cancelled lesson cannot be completed");
      }

      const updated = await app.db.transaction(async (tx) => {
        const [row] = await tx
          .update(lessons)
          .set({
            status: "completed",
            attendance: body.attendance,
            ...(body.notes !== undefined && { notes: body.notes }),
            ...(body.homework !== undefined && { homework: body.homework }),
            ...(body.feedback !== undefined && { feedback: body.feedback }),
            ...(body.scores !== undefined && { scores: body.scores }),
            ...(body.corrections !== undefined && {
              corrections: body.corrections,
            }),
            updatedAt: new Date(),
          })
          .where(eq(lessons.id, id))
          .returning();
        if (!row) throw notFound("Lesson not found");

        // Completing a planned lesson advances the enrollment once (re-completion does not).
        if (
          existing.status !== "completed" &&
          existing.enrollmentId &&
          existing.lessonPlanId
        ) {
          const [enrollment] = await tx
            .select({ nextPlanIndex: enrollments.nextPlanIndex })
            .from(enrollments)
            .where(eq(enrollments.id, existing.enrollmentId))
            .limit(1);
          if (enrollment) {
            await tx
              .update(enrollments)
              .set({ nextPlanIndex: enrollment.nextPlanIndex + 1 })
              .where(eq(enrollments.id, existing.enrollmentId));
          }
        }

        return row;
      });

      await logActivity(app.db, {
        actorId: request.user.sub,
        action: "lesson.completed",
        targetType: "lesson",
        targetId: id,
        summary: `Completed lesson "${existing.title}"`,
      });

      return updated;
    },
  );

  app.post(
    "/:id/ratings",
    { preHandler: app.authenticate },
    async (request, reply) => {
      const { id } = idParams.parse(request.params);
      const body = rateSchema.parse(request.body);

      const [lesson] = await app.db
        .select({
          teacherId: lessons.teacherId,
          studentId: lessons.studentId,
          status: lessons.status,
          attendance: lessons.attendance,
        })
        .from(lessons)
        .where(eq(lessons.id, id))
        .limit(1);
      if (!lesson) throw notFound("Lesson not found");

      if (request.user.sub !== lesson.studentId) {
        throw forbidden("Only the enrolled student can rate this lesson");
      }
      if (lesson.status !== "completed") {
        throw badRequest("You can rate a lesson once it is completed");
      }
      if (lesson.attendance === "no-show") {
        throw badRequest("Lessons you missed cannot be rated");
      }

      const from = body.from ?? "student";
      const [alreadyRated] = await app.db
        .select({ id: ratings.id })
        .from(ratings)
        .where(and(eq(ratings.lessonId, id), eq(ratings.from, from)))
        .limit(1);
      if (alreadyRated) {
        throw conflict(
          from === "parent"
            ? "A parent rating already exists for this lesson"
            : "You already rated this lesson",
        );
      }

      const [author] = await app.db
        .select({ name: users.name })
        .from(users)
        .where(eq(users.id, request.user.sub))
        .limit(1);
      const [profile] = await app.db
        .select({ guardianName: studentProfiles.guardianName })
        .from(studentProfiles)
        .where(eq(studentProfiles.userId, request.user.sub))
        .limit(1);
      const authorName =
        from === "parent"
          ? (profile?.guardianName ??
            `Parent of ${author?.name.split(" ")[0] ?? "student"}`)
          : (author?.name ?? "Student");

      const [rating] = await app.db
        .insert(ratings)
        .values({
          lessonId: id,
          teacherId: lesson.teacherId,
          studentId: lesson.studentId,
          from,
          authorId: from === "student" ? request.user.sub : null,
          authorName,
          score: body.score,
          comment: body.comment ?? null,
        })
        .returning();
      if (!rating) throw new Error("Failed to create rating");

      await logActivity(app.db, {
        actorId: request.user.sub,
        action: "lesson.rated",
        targetType: "lesson",
        targetId: id,
        summary: `${body.score}★ (${from})`,
      });

      reply.status(201);
      return rating;
    },
  );

  app.post(
    "/:id/cancel",
    { preHandler: app.requireRole("student") },
    async (request) => {
      const { id } = idParams.parse(request.params);
      const body = cancelSchema.parse(request.body ?? {});

      const [lesson] = await app.db
        .select({
          studentId: lessons.studentId,
          teacherId: lessons.teacherId,
          date: lessons.date,
          time: lessons.time,
          status: lessons.status,
          title: lessons.title,
        })
        .from(lessons)
        .where(eq(lessons.id, id))
        .limit(1);
      if (!lesson) throw notFound("Lesson not found");
      if (lesson.studentId !== request.user.sub) throw forbidden();
      // No status pre-check: the update below is status-predicated, so a lesson
      // that is already cancelled resolves to one deterministic 409 instead of a
      // 400/409 split depending on timing.

      const [prefs] = await app.db
        .select({
          lateHours: settings.studentLateCancellationHours,
        })
        .from(settings)
        .where(eq(settings.id, 1))
        .limit(1);
       const lateHours = prefs?.lateHours ?? 24;

      // The authoritative decision lives inside the transaction: the update is
      // status-predicated, so a concurrent cancel gets 409 instead of a second
      // refund, and the refund evidence (the `booking` debit) is re-read under
      // the student lock.
      const { lesson: updated, refunded } = await app.db.transaction(async (tx) => {
        await lockStudentCredits(tx, lesson.studentId);
        const [row] = await tx
          .update(lessons)
          .set({
            status: "cancelled",
            cancelReason: body.reason?.trim() || "Cancelled by student",
            updatedAt: new Date(),
          })
          .where(and(eq(lessons.id, id), eq(lessons.status, "scheduled")))
          .returning();
        if (!row) throw conflict("This lesson has already been cancelled");
        // Refund evidence: the same lesson must carry a `booking` debit for this
        // same student. An adjustment or another student's entry is not evidence.
        const refund =
          (await isLessonCharged(tx, id, row.studentId)) &&
          hoursUntil(row.date, row.time) >= lateHours;
        if (refund) {
          await tx.insert(creditEntries).values({
            studentId: row.studentId,
            hours: 1,
            reason: "refund",
            description: "Cancelled lesson credit return",
            lessonId: id,
            actorId: request.user.sub,
          });
        }
        return { lesson: row, refunded: refund };
      });

      await logActivity(app.db, {
        actorId: request.user.sub,
        action: "lesson.cancelledByStudent",
        targetType: "lesson",
        targetId: id,
        summary: refunded ? "Cancelled with refund" : "Late cancellation, no refund",
      });

      return { ...updated, refunded };
    },
  );

  app.post(
    "/:id/absence",
    { preHandler: app.requireRole(["admin", "manager"]) },
    async (request, reply) => {
      const { id } = idParams.parse(request.params);
      const body = absenceSchema.parse(request.body);

      const [lesson] = await app.db
        .select({
          teacherId: lessons.teacherId,
          studentId: lessons.studentId,
          date: lessons.date,
          time: lessons.time,
          status: lessons.status,
        })
        .from(lessons)
        .where(eq(lessons.id, id))
        .limit(1);
      if (!lesson) throw notFound("Lesson not found");
      if (
        request.user.role === "manager" &&
        !(await managerOwnsTeacher(app.db, request.user.sub, lesson.teacherId))
      ) {
        throw forbidden();
      }
      if (slotStartDate(lesson.date, lesson.time).getTime() > Date.now()) {
        throw badRequest("You can only record an absence once the lesson has started");
      }

      const [existingAbsence] = await app.db
        .select({ id: absences.id })
        .from(absences)
        .where(eq(absences.lessonId, id))
        .limit(1);
      if (existingAbsence) {
        throw conflict("An absence is already recorded for this lesson");
      }

      const note = body.note.trim();
      if (note.length < 5) {
        throw badRequest("Describe what happened (at least 5 characters)");
      }

      const [prefs] = await app.db
        .select({ refund: settings.refundTeacherCancellations })
        .from(settings)
        .where(eq(settings.id, 1))
        .limit(1);
      const refundEnabled = prefs?.refund ?? true;

      // Re-check and decide inside the lock: the pre-check above only fast-fails,
      // the transaction is what makes "one absence, one refund" true under race.
      const { absence: created, refunded } = await app.db.transaction(
        async (tx) => {
          await lockStudentCredits(tx, lesson.studentId);
          const [duplicate] = await tx
            .select({ id: absences.id })
            .from(absences)
            .where(eq(absences.lessonId, id))
            .limit(1);
          if (duplicate) {
            throw conflict("An absence is already recorded for this lesson");
          }

          let absence: typeof absences.$inferSelect | undefined;
          try {
            [absence] = await tx
              .insert(absences)
              .values({
                lessonId: id,
                teacherId: lesson.teacherId,
                note,
                reportedBy: request.user.sub,
              })
              .returning();
          } catch (error) {
            if (isUniqueViolation(error)) {
              throw conflict("An absence is already recorded for this lesson");
            }
            throw error;
          }
          if (!absence) throw new Error("Failed to record absence");

          const [cancelled] = await tx
            .update(lessons)
            .set({
              status: "cancelled",
              cancelReason: "Teacher absent; the student was present.",
              updatedAt: new Date(),
            })
            .where(and(eq(lessons.id, id), ne(lessons.status, "cancelled")))
            .returning({ id: lessons.id });

          // Only a real first transition to cancelled, for a lesson that was
          // actually charged to this student, may mint a refund.
          const refund =
            refundEnabled &&
            !!cancelled &&
            (await isLessonCharged(tx, id, lesson.studentId));
          if (refund) {
            await tx.insert(creditEntries).values({
              studentId: lesson.studentId,
              hours: 1,
              reason: "refund",
              description: "Teacher absence refund",
              lessonId: id,
              actorId: request.user.sub,
            });
          }

          return { absence, refunded: refund };
        },
      );

      await logActivity(app.db, {
        actorId: request.user.sub,
        action: "absence.recorded",
        targetType: "lesson",
        targetId: id,
        summary: refunded ? `${note} (credit refunded)` : note,
      });

      reply.status(201);
      return created;
    },
  );
};
