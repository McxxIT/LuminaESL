import "dotenv/config";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { loadEnv } from "../config/env.js";
import { pgTypes } from "../plugins/db.js";

/**
 * Production-safe migration runner. `drizzle-kit migrate` is a devDependency,
 * so the runtime image runs this bundle instead. The Dockerfile copies
 * `src/db/migrations` to `dist/migrations`, which is exactly where
 * `import.meta.url` resolves once this file is bundled to `dist/migrate.mjs`.
 */

const env = loadEnv();
const migrationsFolder = fileURLToPath(new URL("./migrations", import.meta.url));

const client = postgres(env.DATABASE_URL, {
  max: 1,
  // Supabase Supavisor (port 6543) is transaction-mode; named prepared
  // statements can be reused on a backend that never saw them.
  prepare: false,
  onnotice: () => undefined,
  types: pgTypes,
});

try {
  await migrate(drizzle(client), { migrationsFolder });
  console.log("Migrations applied.");
} catch (error) {
  console.error(
    "Migration failed:",
    error instanceof Error ? error.message : error,
  );
  process.exitCode = 1;
} finally {
  await client.end({ timeout: 5 });
}
