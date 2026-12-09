import { describe, expect, it } from "vitest";
import { googleMeetAccount, teacherProfiles } from "../src/db/schema";
import type { DbOrTx } from "../src/lib/db-handle";
import { persistGoogleConnection } from "../src/routes/auth";

type InsertCall = {
  table: unknown;
  values: Record<string, unknown>;
  conflict?: { target?: unknown; set?: unknown };
};

function fakeDb({ returnRow = true }: { returnRow?: boolean } = {}) {
  const inserts: InsertCall[] = [];
  const db = {
    insert: (table: unknown) => ({
      values: (values: Record<string, unknown>) => {
        const call: InsertCall = { table, values };
        inserts.push(call);
        return {
          onConflictDoUpdate: (config: {
            target?: unknown;
            set?: unknown;
          }) => {
            call.conflict = config;
            return {
              returning: async () =>
                returnRow ? [{ id: 1, userId: values.userId }] : [],
            };
          },
        };
      },
    }),
  };
  return { db: db as unknown as DbOrTx, inserts };
}

const now = new Date("2026-12-09T08:15:00.000Z");
const base = {
  userId: "11111111-1111-1111-1111-111111111111",
  encryptedToken: "v1:iv:tag:data",
  accountEmail: "teacher@example.com",
  now,
};

describe("persistGoogleConnection", () => {
  it("upserts a teacher profile so a missing row is created instead of silently skipped", async () => {
    const { db, inserts } = fakeDb();

    await persistGoogleConnection(db, { scope: "teacher", ...base });

    expect(inserts).toHaveLength(1);
    const [call] = inserts;
    expect(call?.table).toBe(teacherProfiles);
    expect(call?.values).toMatchObject({
      userId: base.userId,
      hireDate: "2026-12-09",
      googleRefreshToken: base.encryptedToken,
      googleAccountEmail: base.accountEmail,
      googleConnectedAt: now,
    });
    expect(call?.conflict?.target).toBe(teacherProfiles.userId);
    expect(call?.conflict?.set).toMatchObject({
      googleRefreshToken: base.encryptedToken,
      googleAccountEmail: base.accountEmail,
      googleConnectedAt: now,
    });
    // hireDate is only needed for the row-creating insert.
    expect(call?.conflict?.set).not.toHaveProperty("hireDate");
  });

  it("upserts the singleton school account", async () => {
    const { db, inserts } = fakeDb();

    await persistGoogleConnection(db, {
      scope: "school",
      ...base,
      accountEmail: "school@example.com",
    });

    expect(inserts).toHaveLength(1);
    const [call] = inserts;
    expect(call?.table).toBe(googleMeetAccount);
    expect(call?.values).toMatchObject({
      id: 1,
      refreshToken: base.encryptedToken,
      accountEmail: "school@example.com",
      connectedAt: now,
      updatedAt: now,
    });
    expect(call?.conflict?.target).toBe(googleMeetAccount.id);
  });

  it("throws when the database reports no saved teacher row", async () => {
    const { db } = fakeDb({ returnRow: false });

    await expect(
      persistGoogleConnection(db, { scope: "teacher", ...base }),
    ).rejects.toThrow("teacher_profiles");
  });
});
