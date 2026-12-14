import { eq } from "drizzle-orm";
import { settings } from "../db/schema.js";
import type { DbOrTx } from "./db-handle.js";
import { DEFAULT_SCHOOL_NAME } from "./branding.js";

/**
 * Current school name from the singleton settings row, or the shared fallback.
 * Email senders call this after their transaction commits so the message always
 * carries the admin's saved name.
 */
export async function readSchoolName(db: DbOrTx): Promise<string> {
  const [row] = await db
    .select({ schoolName: settings.schoolName })
    .from(settings)
    .where(eq(settings.id, 1))
    .limit(1);
  const trimmed = row?.schoolName?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : DEFAULT_SCHOOL_NAME;
}
