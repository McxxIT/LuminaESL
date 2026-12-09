import type { FastifyPluginAsync } from "fastify";
import { and, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { creditEntries, users } from "../db/schema.js";
import { logActivity } from "../lib/activity.js";
import { getCreditBalance, lockStudentCredits } from "../lib/credits.js";
import { badRequest, forbidden } from "../lib/errors.js";
import { parsePagination } from "../lib/pagination.js";
import { managerOwnsStudent, managerTeam, teacherStudentIds } from "../lib/scope.js";

const listQuerySchema = z.object({
  studentId: z.string().uuid().optional(),
  reason: z
    .enum(["purchase", "booking", "refund", "adjustment"])
    .optional(),
});

/**
 * A staff credit entry. `hours` may be negative (removing credits) but never
 * zero, and `description` is optional so a client that omits the note still
 * records the entry with a reason-derived default instead of failing 400.
 */
export const createCreditSchema = z.object({
  studentId: z.string().uuid(),
  hours: z
    .number()
    .finite()
    .min(-100)
    .max(100)
    .refine((value) => value !== 0, "hours must not be zero"),
  amount: z.number().int().min(0).optional(),
  reason: z.enum(["purchase", "refund", "adjustment"]),
  description: z.string().trim().max(500).optional(),
});

/** Ledger note used when the caller does not supply one. */
export function defaultCreditDescription(
  reason: "purchase" | "refund" | "adjustment",
): string {
  if (reason === "purchase") return "Lesson credits purchase";
  if (reason === "refund") return "Lesson credit refund";
  return "Credit adjustment";
}

export const creditRoutes: FastifyPluginAsync = async (app) => {
  app.get(
    "/",
    { preHandler: app.authenticate },
    async (request) => {
      const query = listQuerySchema.parse(request.query);
      const { limit, offset } = parsePagination(request.query);
      const conditions: SQL[] = [];

      if (query.studentId) {
        conditions.push(eq(creditEntries.studentId, query.studentId));
      }
      if (query.reason) {
        conditions.push(eq(creditEntries.reason, query.reason));
      }

      if (request.user.role === "student") {
        conditions.push(eq(creditEntries.studentId, request.user.sub));
      } else if (request.user.role === "manager") {
        const team = await managerTeam(app.db, request.user.sub);
        conditions.push(
          team.studentIds.length
            ? inArray(creditEntries.studentId, team.studentIds)
            : sql`false`,
        );
      } else if (request.user.role === "teacher") {
        const students = await teacherStudentIds(app.db, request.user.sub);
        conditions.push(
          students.length
            ? inArray(creditEntries.studentId, students)
            : sql`false`,
        );
      }

      const where = conditions.length ? and(...conditions) : undefined;

      const items = await app.db
        .select()
        .from(creditEntries)
        .where(where)
        .orderBy(desc(creditEntries.createdAt))
        .limit(limit)
        .offset(offset);

      const [totalRow] = await app.db
        .select({ value: sql<number>`count(*)::int` })
        .from(creditEntries)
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
    "/balance/:studentId",
    { preHandler: app.authenticate },
    async (request) => {
      const params = z
        .object({ studentId: z.string().uuid() })
        .parse(request.params);

      if (
        request.user.role === "student" &&
        request.user.sub !== params.studentId
      ) {
        throw forbidden();
      }
      if (
        request.user.role === "teacher" &&
        !(await teacherStudentIds(app.db, request.user.sub)).includes(
          params.studentId,
        )
      ) {
        throw forbidden();
      }
      if (
        request.user.role === "manager" &&
        !(await managerOwnsStudent(app.db, request.user.sub, params.studentId))
      ) {
        throw forbidden();
      }

      const balance = await getCreditBalance(app.db, params.studentId);
      return { studentId: params.studentId, balance };
    },
  );

  app.post(
    "/",
    { preHandler: app.requireRole(["admin", "manager"]) },
    async (request, reply) => {
      const body = createCreditSchema.parse(request.body);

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

      const entry = await app.db.transaction(async (tx) => {
        await lockStudentCredits(tx, body.studentId);
        const description =
          body.description?.trim() || defaultCreditDescription(body.reason);
        const [row] = await tx
          .insert(creditEntries)
          .values({
            studentId: body.studentId,
            hours: body.hours,
            amount: body.amount ?? null,
            reason: body.reason,
            description,
            actorId: request.user.sub,
          })
          .returning();
        if (!row) throw new Error("Failed to record credit entry");

        await logActivity(tx, {
          actorId: request.user.sub,
          action:
            body.reason === "adjustment"
              ? "credits.adjusted"
              : body.reason === "purchase"
                ? "credits.purchased"
                : "credits.refunded",
          targetType: "credit",
          targetId: row.id,
          summary: `${body.hours > 0 ? "Added" : "Removed"} ${Math.abs(body.hours)} lesson credit(s)`,
        });
        return row;
      });

      reply.status(201);
      return entry;
    },
  );
};
