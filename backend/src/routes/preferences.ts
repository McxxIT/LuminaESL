import type { FastifyPluginAsync } from "fastify";
import { eq } from "drizzle-orm";
import { userPreferences } from "../db/schema.js";
import { logActivity } from "../lib/activity.js";
import { badRequest } from "../lib/errors.js";
import {
  mergePreferences,
  normalizePreferences,
  preferencesPatchSchema,
} from "../lib/preferences.js";

/**
 * Self-only preference routes. There is deliberately no `:id` path: a user can
 * only read and write their own row, and the admin user-management routes never
 * expose another person's preferences.
 */
export const preferenceRoutes: FastifyPluginAsync = async (app) => {
  app.get("/", { preHandler: app.authenticate }, async (request) => {
    const [row] = await app.db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, request.user.sub))
      .limit(1);

    return {
      preferences: normalizePreferences(row?.preferences),
      updatedAt: row?.updatedAt.toISOString() ?? null,
    };
  });

  app.patch("/", { preHandler: app.authenticate }, async (request) => {
    const patch = preferencesPatchSchema.parse(request.body ?? {});
    if (Object.keys(patch).length === 0) {
      throw badRequest("No fields to update");
    }

    const [before] = await app.db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, request.user.sub))
      .limit(1);

    const merged = mergePreferences(
      normalizePreferences(before?.preferences),
      patch,
    );

    const [row] = await app.db
      .insert(userPreferences)
      .values({ userId: request.user.sub, preferences: merged })
      .onConflictDoUpdate({
        target: userPreferences.userId,
        set: { preferences: merged, updatedAt: new Date() },
      })
      .returning();
    if (!row) throw new Error("Failed to save preferences");

    // Values may be personal; log only which preference changed.
    await logActivity(app.db, {
      actorId: request.user.sub,
      action: "user.preferences_updated",
      targetType: "user",
      targetId: request.user.sub,
      summary: Object.keys(patch).sort().join(", "),
    });

    return {
      preferences: normalizePreferences(row.preferences),
      updatedAt: row.updatedAt.toISOString(),
    };
  });
};
