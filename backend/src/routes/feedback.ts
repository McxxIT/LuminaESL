import type { FastifyPluginAsync } from "fastify";
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  sql,
  type SQL,
} from "drizzle-orm";
import { z } from "zod";
import {
  attachments,
  feedback,
  feedbackAttachments,
  feedbackEvents,
  users,
} from "../db/schema.js";
import { logActivity } from "../lib/activity.js";
import { badRequest, conflict, forbidden, notFound } from "../lib/errors.js";
import {
  allowedFeedbackTransitions,
  canChangeFeedbackStatus,
  feedbackNoteRequired,
  isTerminalFeedbackStatus,
  type FeedbackStatus,
} from "../lib/feedback-policy.js";
import { parsePagination } from "../lib/pagination.js";

const idParams = z.object({ id: z.string().uuid() });

const feedbackStatusSchema = z.enum([
  "pending",
  "in_progress",
  "ready_for_testing",
  "done",
  "reopened",
  "rejected",
]);

const listQuerySchema = z.object({
  status: feedbackStatusSchema.optional(),
  role: z.enum(["admin", "manager", "teacher", "student"]).optional(),
});

const createFeedbackSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(1).max(5000),
  expectedResult: z.string().trim().min(1).max(5000),
  attachmentIds: z.array(z.string().uuid()).max(3).optional(),
});

const changeStatusSchema = z.object({
  status: feedbackStatusSchema,
  note: z.string().trim().max(2000).optional(),
});

type Db = Parameters<typeof logActivity>[0];

async function loadFeedbackDetail(app: { db: Db }, id: string) {
  const [row] = await app.db
    .select({
      id: feedback.id,
      title: feedback.title,
      description: feedback.description,
      expectedResult: feedback.expectedResult,
      status: feedback.status,
      submittedBy: feedback.submittedBy,
      submittedRole: feedback.submittedRole,
      resolvedBy: feedback.resolvedBy,
      resolvedAt: feedback.resolvedAt,
      createdAt: feedback.createdAt,
      updatedAt: feedback.updatedAt,
      submitterName: users.name,
      submitterEmail: users.email,
      submitterAvatarColor: users.avatarColor,
    })
    .from(feedback)
    .innerJoin(users, eq(users.id, feedback.submittedBy))
    .where(eq(feedback.id, id))
    .limit(1);
  if (!row) throw notFound("Feedback not found");

  const [attachmentRows, eventRows] = await Promise.all([
    app.db
      .select({
        id: attachments.id,
        name: attachments.name,
        type: attachments.type,
        size: attachments.size,
        storageKey: attachments.storageKey,
        uploadedBy: attachments.uploadedBy,
        uploadedAt: attachments.uploadedAt,
      })
      .from(feedbackAttachments)
      .innerJoin(
        attachments,
        eq(attachments.id, feedbackAttachments.attachmentId),
      )
      .where(eq(feedbackAttachments.feedbackId, id))
      .orderBy(asc(feedbackAttachments.position)),
    app.db
      .select({
        id: feedbackEvents.id,
        actorId: feedbackEvents.actorId,
        actorName: users.name,
        fromStatus: feedbackEvents.fromStatus,
        toStatus: feedbackEvents.toStatus,
        note: feedbackEvents.note,
        createdAt: feedbackEvents.createdAt,
      })
      .from(feedbackEvents)
      .innerJoin(users, eq(users.id, feedbackEvents.actorId))
      .where(eq(feedbackEvents.feedbackId, id))
      .orderBy(asc(feedbackEvents.createdAt)),
  ]);

  return {
    ...row,
    submitter: {
      id: row.submittedBy,
      name: row.submitterName,
      email: row.submitterEmail,
      role: row.submittedRole,
      avatarColor: row.submitterAvatarColor,
    },
    attachments: attachmentRows,
    events: eventRows,
  };
}

export const feedbackRoutes: FastifyPluginAsync = async (app) => {
  app.get("/", { preHandler: app.authenticate }, async (request) => {
    const query = listQuerySchema.parse(request.query);
    const { limit, offset } = parsePagination(request.query);
    const conditions: SQL[] = [];

    // Only the admin sees other people's items; everyone else sees their own.
    if (request.user.role !== "admin") {
      conditions.push(eq(feedback.submittedBy, request.user.sub));
    }
    if (query.status) conditions.push(eq(feedback.status, query.status));
    if (query.role) conditions.push(eq(feedback.submittedRole, query.role));

    const where = conditions.length ? and(...conditions) : undefined;

    const rows = await app.db
      .select({
        id: feedback.id,
        title: feedback.title,
        description: feedback.description,
        expectedResult: feedback.expectedResult,
        status: feedback.status,
        submittedBy: feedback.submittedBy,
        submittedRole: feedback.submittedRole,
        resolvedBy: feedback.resolvedBy,
        resolvedAt: feedback.resolvedAt,
        createdAt: feedback.createdAt,
        updatedAt: feedback.updatedAt,
        submitterName: users.name,
        submitterEmail: users.email,
        submitterAvatarColor: users.avatarColor,
      })
      .from(feedback)
      .innerJoin(users, eq(users.id, feedback.submittedBy))
      .where(where)
      .orderBy(desc(feedback.createdAt))
      .limit(limit)
      .offset(offset);

    const [totalRow] = await app.db
      .select({ value: sql<number>`count(*)::int` })
      .from(feedback)
      .where(where);

    const ids = rows.map((row) => row.id);
    const attachmentRows = ids.length
      ? await app.db
          .select({
            feedbackId: feedbackAttachments.feedbackId,
            id: attachments.id,
            name: attachments.name,
            type: attachments.type,
            size: attachments.size,
            storageKey: attachments.storageKey,
            uploadedAt: attachments.uploadedAt,
          })
          .from(feedbackAttachments)
          .innerJoin(
            attachments,
            eq(attachments.id, feedbackAttachments.attachmentId),
          )
          .where(inArray(feedbackAttachments.feedbackId, ids))
          .orderBy(asc(feedbackAttachments.position))
      : [];

    const eventRows = ids.length
      ? await app.db
          .select({
            feedbackId: feedbackEvents.feedbackId,
            id: feedbackEvents.id,
            actorId: feedbackEvents.actorId,
            actorName: users.name,
            fromStatus: feedbackEvents.fromStatus,
            toStatus: feedbackEvents.toStatus,
            note: feedbackEvents.note,
            createdAt: feedbackEvents.createdAt,
          })
          .from(feedbackEvents)
          .innerJoin(users, eq(users.id, feedbackEvents.actorId))
          .where(inArray(feedbackEvents.feedbackId, ids))
          .orderBy(asc(feedbackEvents.createdAt))
      : [];

    const byFeedback = new Map<string, typeof attachmentRows>();
    for (const attachment of attachmentRows) {
      const list = byFeedback.get(attachment.feedbackId) ?? [];
      list.push(attachment);
      byFeedback.set(attachment.feedbackId, list);
    }

    const eventsByFeedback = new Map<string, typeof eventRows>();
    for (const event of eventRows) {
      const list = eventsByFeedback.get(event.feedbackId) ?? [];
      list.push(event);
      eventsByFeedback.set(event.feedbackId, list);
    }

    const items = rows.map((row) => ({
      ...row,
      submitter: {
        id: row.submittedBy,
        name: row.submitterName,
        email: row.submitterEmail,
        role: row.submittedRole,
        avatarColor: row.submitterAvatarColor,
      },
      attachments: (byFeedback.get(row.id) ?? []).map((attachment) => ({
        id: attachment.id,
        name: attachment.name,
        type: attachment.type,
        size: attachment.size,
        storageKey: attachment.storageKey,
        uploadedAt: attachment.uploadedAt,
      })),
      events: (eventsByFeedback.get(row.id) ?? []).map((event) => ({
        id: event.id,
        actorId: event.actorId,
        actorName: event.actorName,
        fromStatus: event.fromStatus,
        toStatus: event.toStatus,
        note: event.note,
        createdAt: event.createdAt,
      })),
    }));

    return { items, total: totalRow?.value ?? 0, limit, offset };
  });

  app.post("/", { preHandler: app.authenticate }, async (request, reply) => {
    const body = createFeedbackSchema.parse(request.body);
    const attachmentIds = [...new Set(body.attachmentIds ?? [])];

    if (attachmentIds.length) {
      const rows = await app.db
        .select({ id: attachments.id, uploadedBy: attachments.uploadedBy })
        .from(attachments)
        .where(inArray(attachments.id, attachmentIds));
      if (rows.length !== attachmentIds.length) {
        throw badRequest("One of the attachments no longer exists.");
      }
      if (rows.some((row) => row.uploadedBy !== request.user.sub)) {
        throw forbidden("You can only attach files you uploaded.");
      }
    }

    const created = await app.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(feedback)
        .values({
          title: body.title,
          description: body.description,
          expectedResult: body.expectedResult,
          submittedBy: request.user.sub,
          submittedRole: request.user.role,
        })
        .returning({ id: feedback.id });
      if (!row) throw new Error("Failed to create feedback");

      if (attachmentIds.length) {
        await tx.insert(feedbackAttachments).values(
          attachmentIds.map((attachmentId, position) => ({
            feedbackId: row.id,
            attachmentId,
            position,
          })),
        );
      }

      await tx.insert(feedbackEvents).values({
        feedbackId: row.id,
        actorId: request.user.sub,
        toStatus: "pending",
      });

      await logActivity(tx, {
        actorId: request.user.sub,
        action: "feedback.created",
        targetType: "feedback",
        targetId: row.id,
        summary: `Reported an issue: ${body.title}`,
      });

      return row;
    });

    reply.status(201);
    return loadFeedbackDetail(app, created.id);
  });

  app.get("/:id", { preHandler: app.authenticate }, async (request) => {
    const { id } = idParams.parse(request.params);
    const detail = await loadFeedbackDetail(app, id);
    if (detail.submittedBy !== request.user.sub && request.user.role !== "admin") {
      // Same body as a foreign id: do not reveal that the item exists.
      throw forbidden("You do not have access to this feedback");
    }
    return detail;
  });

  app.patch("/:id/status", { preHandler: app.authenticate }, async (request) => {
    const { id } = idParams.parse(request.params);
    const body = changeStatusSchema.parse(request.body);
    const next = body.status as FeedbackStatus;

    const [existing] = await app.db
      .select({
        id: feedback.id,
        status: feedback.status,
        submittedBy: feedback.submittedBy,
        title: feedback.title,
      })
      .from(feedback)
      .where(eq(feedback.id, id))
      .limit(1);
    if (!existing) throw notFound("Feedback not found");

    if (
      request.user.role !== "admin" &&
      existing.submittedBy !== request.user.sub
    ) {
      throw forbidden("You do not have access to this feedback");
    }

    const current = existing.status as FeedbackStatus;
    if (!canChangeFeedbackStatus(request.user.role, current, next)) {
      const allowed = allowedFeedbackTransitions(request.user.role, current);
      throw badRequest(
        request.user.role === "admin"
          ? `An item in "${current}" can only move to ${allowed.length ? allowed.join(", ") : "nothing (it is closed)"}.`
          : current === "ready_for_testing"
            ? "You can only mark this done or send it back to the developer."
            : "You can only update this once it is ready for testing.",
      );
    }

    const note = body.note?.trim() || null;
    if (feedbackNoteRequired(next) && (!note || note.length < 3)) {
      throw badRequest(
        next === "reopened"
          ? "Add a note so the developer knows what still fails."
          : "Add a note explaining why this is being declined.",
      );
    }

    const terminal = isTerminalFeedbackStatus(next);

    const updated = await app.db.transaction(async (tx) => {
      const [row] = await tx
        .update(feedback)
        .set({
          status: next,
          updatedAt: new Date(),
          resolvedBy: terminal ? request.user.sub : null,
          resolvedAt: terminal ? new Date() : null,
        })
        .where(and(eq(feedback.id, id), eq(feedback.status, current)))
        .returning({ id: feedback.id });
      if (!row) throw conflict("This feedback was updated by someone else.");

      await tx.insert(feedbackEvents).values({
        feedbackId: id,
        actorId: request.user.sub,
        fromStatus: current,
        toStatus: next,
        note,
      });

      await logActivity(tx, {
        actorId: request.user.sub,
        action: "feedback.status_changed",
        targetType: "feedback",
        targetId: id,
        summary: `${existing.title}: ${current} -> ${next}`,
      });

      return row;
    });

    return loadFeedbackDetail(app, updated.id);
  });
};
