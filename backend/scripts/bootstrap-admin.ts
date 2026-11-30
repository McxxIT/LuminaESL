import "dotenv/config";
import { count, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { z } from "zod";
import { loadEnv } from "../src/config/env";
import { assertBootstrapAllowed } from "../src/db/bootstrap-guard";
import * as schema from "../src/db/schema";
import { users } from "../src/db/schema";
import { deliverInvite, issueInvite } from "../src/lib/invites";
import { createMailer } from "../src/lib/mailer";
import { unusablePasswordHash } from "../src/lib/password";
import { pgTypes } from "../src/plugins/db";

/**
 * Creates the first admin as an invited account with no password, then sends
 * the same set-password invitation an admin would send from the UI. Refuses as
 * soon as any admin exists. Never prints the token, the link or a password.
 */

const emailSchema = z
  .string()
  .trim()
  .email()
  .transform((value) => value.toLowerCase());
const nameSchema = z.string().trim().min(1).max(120);
const USAGE = "Usage: npm run admin:bootstrap -- <admin-email> [display-name]";

/** Mailer logging only: `log` mode masks the address and never logs the link. */
const logger = {
  info: (obj: object, message?: string) => console.log("[mail]", message ?? "", obj),
  warn: (obj: object, message?: string) => console.warn("[mail]", message ?? "", obj),
};

async function main(): Promise<void> {
  const [rawEmail, rawName] = process.argv.slice(2);
  const email = emailSchema.safeParse(rawEmail);
  const name = nameSchema.safeParse(rawName ?? "Administrator");
  if (!email.success || !name.success) {
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }

  const env = loadEnv();
  const client = postgres(env.DATABASE_URL, {
    max: 1,
    onnotice: () => undefined,
    types: pgTypes,
  });
  const db = drizzle(client, { schema });

  try {
    const [existing] = await db
      .select({ total: count() })
      .from(users)
      .where(eq(users.role, "admin"));
    assertBootstrapAllowed(Number(existing?.total ?? 0));

    // Issue the invite inside the transaction, mail it after commit: the same
    // ordering the admin UI uses, so a mail failure cannot leave a half user.
    const { token, user } = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(users)
        .values({
          name: name.data,
          email: email.data,
          role: "admin",
          status: "invited",
          passwordHash: unusablePasswordHash(),
        })
        .returning();
      if (!created) throw new Error("Could not create the admin account");
      const inviteToken = await issueInvite(tx, created.id, {
        now: new Date(),
        cooldownSeconds: 0,
      });
      return { token: inviteToken, user: created };
    });

    const outcome = await deliverInvite({
      mailer: createMailer(env, logger),
      env,
      log: logger,
      user: { name: user.name, email: user.email },
      token,
      actorRole: "admin",
    });

    console.log(
      outcome.sent
        ? `Created admin ${user.email} and sent the invitation email.`
        : `Created admin ${user.email}, but the invitation email could not be sent. Resend it from the admin UI.`,
    );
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
