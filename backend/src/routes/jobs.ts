import { timingSafeEqual } from "node:crypto";
import type { FastifyPluginAsync } from "fastify";
import type { Env } from "../config/env.js";
import { notFound, unauthorized } from "../lib/errors.js";
import { readSchoolName } from "../lib/school-name.js";
import { runNotifyJob } from "../jobs/notify.js";
import { createNotificationStore } from "../jobs/notification-store.js";

/**
 * Secret-guarded notification trigger for an external scheduler (Vercel Cron,
 * GitHub Actions, cron-job.org). The GET has side effects by design: Vercel Cron
 * only issues GET. When neither secret is configured the route is a 404, so a
 * public deployment cannot be triggered anonymously or probed for its existence.
 */

export function configuredJobSecrets(env: Env): string[] {
  return [env.JOBS_SECRET, env.CRON_SECRET].filter(
    (value): value is string => Boolean(value && value.trim().length > 0),
  );
}

function constantTimeEqual(candidate: string, expected: string): boolean {
  const left = Buffer.from(candidate);
  const right = Buffer.from(expected);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/** Bearer token or `x-jobs-secret`; returns null when neither is present. */
export function extractJobSecret(headers: {
  authorization?: string;
  "x-jobs-secret"?: string | string[];
}): string | null {
  const header = headers["x-jobs-secret"];
  const fromHeader = Array.isArray(header) ? header[0] : header;
  if (typeof fromHeader === "string" && fromHeader.trim().length > 0) {
    return fromHeader.trim();
  }
  const authorization = headers.authorization;
  if (typeof authorization !== "string") return null;
  const match = /^Bearer\s+(.+)$/i.exec(authorization.trim());
  return match ? (match[1] ?? "").trim() : null;
}

export const jobsRoutes: FastifyPluginAsync = async (app) => {
  app.get("/notify", async (request) => {
    const secrets = configuredJobSecrets(app.config);
    if (secrets.length === 0) {
      throw notFound("Notification jobs are not enabled");
    }

    const candidate = extractJobSecret(request.headers);
    if (
      !candidate ||
      !secrets.some((secret) => constantTimeEqual(candidate, secret))
    ) {
      throw unauthorized("A valid jobs secret is required");
    }

    const now = new Date();
    return runNotifyJob({
      store: createNotificationStore(app.db, app.config.JOBS_TIMEZONE),
      mailer: app.mailer,
      schoolName: await readSchoolName(app.db),
      now,
      logger: request.log,
    });
  });
};
