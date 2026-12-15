import { randomUUID } from "node:crypto";
import type { FastifyPluginAsync } from "fastify";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { settings } from "../db/schema.js";
import { logActivity } from "../lib/activity.js";
import { brandingLogoUrl, DEFAULT_SCHOOL_NAME } from "../lib/branding.js";
import { badRequest } from "../lib/errors.js";
import { isValidClockTime } from "../lib/time.js";
import { sendSchoolLogo } from "./branding.js";

const timeSchema = z
  .string()
  .refine(isValidClockTime, "Time must be in HH:MM 24-hour format");

const updateSettingsSchema = z.object({
  schoolName: z.string().trim().min(1).max(200).optional(),
  onTheSpotCancellationHours: z.number().int().min(0).max(168).optional(),
  performanceWindowDays: z.number().int().min(1).max(365).optional(),
  bookingDayStart: timeSchema.optional(),
  bookingDayEnd: timeSchema.optional(),
  studentLateCancellationHours: z.number().int().min(0).max(168).optional(),
  refundTeacherCancellations: z.boolean().optional(),
});

/** SVG is deliberately excluded: it can carry script when served inline. */
const LOGO_TYPES = /^image\/(png|jpeg|webp)$/;
const MAX_LOGO_BYTES = 1024 * 1024;

/** Extension from the validated MIME type, so the public route can set a type. */
function logoExtension(mimetype: string): string {
  if (mimetype === "image/jpeg") return ".jpg";
  if (mimetype === "image/webp") return ".webp";
  return ".png";
}

type SettingsRow = typeof settings.$inferSelect;

/** Public-facing settings shape: `logoKey` stays server-side. */
function presentSettings(
  storage: Parameters<typeof brandingLogoUrl>[0],
  row: SettingsRow | undefined,
) {
  if (!row) {
    return { id: 1, schoolName: DEFAULT_SCHOOL_NAME, logoUrl: null as string | null };
  }
  const { logoKey, ...rest } = row;
  return {
    ...rest,
    logoUrl: brandingLogoUrl(storage, logoKey, row.logoUpdatedAt),
  };
}

export const settingsRoutes: FastifyPluginAsync = async (app) => {
  app.get(
    "/",
    { preHandler: app.authenticate },
    async () => {
      const [row] = await app.db
        .select()
        .from(settings)
        .where(eq(settings.id, 1))
        .limit(1);
      return presentSettings(app.storage, row);
    },
  );

  app.patch(
    "/",
    { preHandler: app.requireRole("admin") },
    async (request) => {
      const body = updateSettingsSchema.parse(request.body);
      if (Object.keys(body).length === 0) {
        throw badRequest("No fields to update");
      }

      const [before] = await app.db
        .select()
        .from(settings)
        .where(eq(settings.id, 1))
        .limit(1);

      const [row] = await app.db
        .insert(settings)
        .values({ id: 1, ...body })
        .onConflictDoUpdate({ target: settings.id, set: body })
        .returning();
      if (!row) throw new Error("Failed to save settings");

      const changes = (Object.keys(body) as (keyof typeof body)[])
        .filter((key) => before?.[key] !== row[key])
        .map((key) => `${key}: ${String(before?.[key])} → ${String(row[key])}`);
      if (changes.length) {
        await logActivity(app.db, {
          actorId: request.user.sub,
          action: "settings.updated",
          targetType: "school",
          targetId: "settings",
          summary: changes.join("; "),
        });
      }

      return presentSettings(app.storage, row);
    },
  );

  /**
   * Compatibility read for clients that cached the logo URL as
   * `/api/v1/settings/logo` before the public branding routes shipped. New
   * clients use `GET /api/v1/branding/logo`; this keeps an old cache from
   * producing a 404 on every first paint. Reads stay public (sign-in needs the
   * mark before a session exists) and expose only the image bytes.
   */
  app.get("/logo", (request, reply) => sendSchoolLogo(app, request, reply));

  /** Upload/replace the school logo. Admin only; PNG/JPEG/WebP under 1 MB. */
  app.post(
    "/logo",
    { preHandler: app.requireRole("admin") },
    async (request) => {
      const file = await request.file();
      if (!file) throw badRequest("No image provided");
      if (!LOGO_TYPES.test(file.mimetype)) {
        throw badRequest("Upload a PNG, JPEG, or WebP image.");
      }
      const buffer = await file.toBuffer();
      if (buffer.length === 0) throw badRequest("The image is empty");
      if (buffer.length > MAX_LOGO_BYTES) {
        throw badRequest("School logos must be 1 MB or smaller.");
      }

      const [existing] = await app.db
        .select({ logoKey: settings.logoKey })
        .from(settings)
        .where(eq(settings.id, 1))
        .limit(1);

      const storageKey = `branding/logo-${randomUUID()}${logoExtension(file.mimetype)}`;
      await app.storage.put("avatars", storageKey, buffer, file.mimetype);
      const updatedAt = new Date();

      try {
        await app.db.transaction(async (tx) => {
          await tx
            .insert(settings)
            .values({ id: 1, logoKey: storageKey, logoUpdatedAt: updatedAt })
            .onConflictDoUpdate({
              target: settings.id,
              set: { logoKey: storageKey, logoUpdatedAt: updatedAt },
            });
          await logActivity(tx, {
            actorId: request.user.sub,
            action: "settings.logo_updated",
            targetType: "school",
            targetId: "settings",
            summary: "Logo updated",
          });
        });
      } catch (error) {
        await app.storage.remove("avatars", storageKey);
        throw error;
      }

      // Replace only after the row points at the new object.
      if (existing?.logoKey) {
        await app.storage.remove("avatars", existing.logoKey);
      }

      return {
        logoUrl: brandingLogoUrl(app.storage, storageKey, updatedAt),
      };
    },
  );

  /** Remove the school logo; the letter mark returns. Admin only, idempotent. */
  app.delete(
    "/logo",
    { preHandler: app.requireRole("admin") },
    async (request) => {
      const [existing] = await app.db
        .select({ logoKey: settings.logoKey })
        .from(settings)
        .where(eq(settings.id, 1))
        .limit(1);

      if (existing?.logoKey) {
        await app.db.transaction(async (tx) => {
          await tx
            .update(settings)
            .set({ logoKey: null, logoUpdatedAt: null })
            .where(eq(settings.id, 1));
          await logActivity(tx, {
            actorId: request.user.sub,
            action: "settings.logo_updated",
            targetType: "school",
            targetId: "settings",
            summary: "Logo removed",
          });
        });
        await app.storage.remove("avatars", existing.logoKey);
      }

      return { logoUrl: null };
    },
  );
};
