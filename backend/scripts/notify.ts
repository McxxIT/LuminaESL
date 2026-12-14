import "dotenv/config";
import { parseArgs } from "node:util";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { loadEnv } from "../src/config/env";
import * as schema from "../src/db/schema";
import { createMailer } from "../src/lib/mailer";
import { readSchoolName } from "../src/lib/school-name";
import {
  DELIVERY_KINDS,
  type DeliveryKind,
} from "../src/lib/notification-planner";
import { runNotifyJob } from "../src/jobs/notify";
import { createNotificationStore } from "../src/jobs/notification-store";
import { pgTypes } from "../src/plugins/db";

/**
 * Manual notification run, or a dry run for a scheduler's smoke check. Prints
 * only counts, kinds, user ids and target keys; never an address, body or link.
 *
 *   npm run jobs:notify:dry
 *   npx tsx scripts/notify.ts --limit 10
 *   npx tsx scripts/notify.ts --kind lesson_reminder_24h,new_booking
 */

const USAGE =
  "Usage: npm run jobs:notify | jobs:notify:dry, or tsx scripts/notify.ts [--dry-run] [--limit N] [--kind <kind[,kind]>]";

const logger = {
  info: (obj: object, message?: string) => console.log("[notify]", message ?? "", obj),
  warn: (obj: object, message?: string) => console.warn("[notify]", message ?? "", obj),
};

function parseKinds(raw: string | undefined): DeliveryKind[] | undefined {
  if (!raw) return undefined;
  const kinds = raw
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const invalid = kinds.filter(
    (value) => !(DELIVERY_KINDS as readonly string[]).includes(value),
  );
  if (invalid.length > 0 || kinds.length === 0) {
    throw new Error(`Unknown kind(s): ${invalid.join(", ") || "(none)"}. ${USAGE}`);
  }
  return kinds as DeliveryKind[];
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      "dry-run": { type: "boolean", default: false },
      limit: { type: "string" },
      kind: { type: "string" },
    },
    allowPositionals: false,
  });

  const kinds = parseKinds(values.kind);
  let limit: number | undefined;
  if (values.limit !== undefined) {
    limit = Number(values.limit);
    if (!Number.isInteger(limit) || limit < 0) {
      throw new Error(`--limit must be a non-negative integer. ${USAGE}`);
    }
  }

  const env = loadEnv();
  const client = postgres(env.DATABASE_URL, {
    max: 1,
    onnotice: () => undefined,
    types: pgTypes,
  });
  const db = drizzle(client, { schema });

  try {
    const result = await runNotifyJob({
      store: createNotificationStore(db, env.JOBS_TIMEZONE),
      mailer: createMailer(env, logger),
      schoolName: await readSchoolName(db),
      now: new Date(),
      logger,
      dryRun: values["dry-run"],
      kinds,
      limit,
    });

    console.log(JSON.stringify(result, null, 2));
    if (result.failed > 0) {
      process.exitCode = 1;
    }
  } finally {
    await client.end({ timeout: 5 });
  }
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
