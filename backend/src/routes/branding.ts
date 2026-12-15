import { extname } from "node:path";
import type {
  FastifyInstance,
  FastifyPluginAsync,
  FastifyReply,
  FastifyRequest,
} from "fastify";
import { eq } from "drizzle-orm";
import { settings } from "../db/schema.js";
import { brandingLogoUrl, DEFAULT_SCHOOL_NAME } from "../lib/branding.js";
import { notFound } from "../lib/errors.js";

/** Extension → MIME for the local driver, which does not store a content type. */
function logoContentType(key: string): string {
  const ext = extname(key).toLowerCase();
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  return "image/png";
}

/**
 * Stream the stored logo bytes with cache validators, or a clean 404 when no
 * logo is configured. Shared by the public `/branding/logo` read and the legacy
 * `/settings/logo` alias, so both paths answer identically.
 */
export async function sendSchoolLogo(
  app: FastifyInstance,
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const [row] = await app.db
    .select({ logoKey: settings.logoKey, logoUpdatedAt: settings.logoUpdatedAt })
    .from(settings)
    .where(eq(settings.id, 1))
    .limit(1);
  if (!row?.logoKey) throw notFound("No school logo");

  const object = await app.storage.open("avatars", row.logoKey);
  if (!object) throw notFound("School logo is missing from storage");

  const etag = `"logo-${row.logoUpdatedAt?.getTime() ?? row.logoKey}"`;
  reply.header("Cache-Control", "public, max-age=300");
  reply.header("ETag", etag);
  if (request.headers["if-none-match"] === etag) {
    return reply.status(304).send();
  }
  return reply
    .type(object.contentType ?? logoContentType(row.logoKey))
    .send(object.stream);
}

/**
 * Public branding reads. Sign-in, set-password, and the first paint need the
 * name/logo before a session exists, so these routes never authenticate and
 * never expose the storage key or any other settings.
 */
export const brandingRoutes: FastifyPluginAsync = async (app) => {
  app.get("/", async (request, reply) => {
    const [row] = await app.db
      .select({
        schoolName: settings.schoolName,
        logoKey: settings.logoKey,
        logoUpdatedAt: settings.logoUpdatedAt,
      })
      .from(settings)
      .where(eq(settings.id, 1))
      .limit(1);

    reply.header("Cache-Control", "public, max-age=300");
    return {
      schoolName: row?.schoolName?.trim() || DEFAULT_SCHOOL_NAME,
      logoUrl: brandingLogoUrl(app.storage, row?.logoKey, row?.logoUpdatedAt),
      logoUpdatedAt: row?.logoUpdatedAt?.toISOString() ?? null,
    };
  });

  app.get("/logo", (request, reply) => sendSchoolLogo(app, request, reply));
};
