import { describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance, type FastifyRequest } from "fastify";
import rateLimit from "@fastify/rate-limit";
import {
  DEFAULT_INVITE_SEND_MAX_PER_HOUR,
  createInviteBudget,
  inviteBudgetKey,
  resolveInviteSendMax,
} from "../src/lib/invite-budget";

const ACTOR_A = "11111111-1111-4111-8111-111111111111";
const ACTOR_B = "22222222-2222-4222-8222-222222222222";

/**
 * `applyRateLimit` reads `req.routeOptions.config?.rateLimit?.groupId`, so the
 * shared limiter needs a request-shaped object even without an HTTP round trip.
 */
function requestFor(sub?: string): FastifyRequest {
  return {
    user: sub ? { sub, role: "manager", email: "actor@example.test" } : undefined,
    routeOptions: { config: {} },
  } as unknown as FastifyRequest;
}

/** Bare app with the rate-limit plugin only: no database, no routes. */
async function buildPluginApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  await app.register(rateLimit, { max: 1000, timeWindow: "1 minute" });
  await app.ready();
  return app;
}

describe("invite send budget", () => {
  it("should default to 20 per hour, accept an override and key by actor", () => {
    expect(DEFAULT_INVITE_SEND_MAX_PER_HOUR).toBe(20);
    expect(resolveInviteSendMax({})).toBe(20);
    expect(resolveInviteSendMax({ INVITE_SEND_MAX_PER_HOUR: 5 })).toBe(5);
    expect(inviteBudgetKey(requestFor(ACTOR_A))).toBe(`invite:${ACTOR_A}`);
    expect(inviteBudgetKey(requestFor())).toBe("invite:anonymous");
  });

  it("should allow the configured number of sends, then reject the next with 429 RATE_LIMITED", async () => {
    const app = await buildPluginApp();
    try {
      const budget = createInviteBudget(app, 1);
      const actorA = requestFor(ACTOR_A);
      const actorB = requestFor(ACTOR_B);

      await expect(budget(actorA)).resolves.toBeUndefined();
      await expect(budget(actorA)).rejects.toMatchObject({
        statusCode: 429,
        code: "RATE_LIMITED",
        message: expect.stringMatching(/^Too many invitations, retry in \d+ seconds$/),
      });
      // A different actor has an independent bucket.
      await expect(budget(actorB)).resolves.toBeUndefined();
    } finally {
      await app.close();
    }
  });

  it("should answer 429 over HTTP after the shared budget is spent", async () => {
    const app = Fastify({ logger: false });
    await app.register(rateLimit, { max: 1000, timeWindow: "1 minute" });
    const budget = createInviteBudget(app, 2);
    app.post(
      "/probe",
      {
        preHandler: async (request) => {
          const actor = request.headers["x-actor"];
          (request as unknown as { user?: unknown }).user =
            typeof actor === "string"
              ? { sub: actor, role: "manager", email: "actor@example.test" }
              : undefined;
        },
      },
      async (request) => {
        await budget(request);
        return { ok: true };
      },
    );
    await app.ready();
    try {
      const send = (actor: string) =>
        app.inject({ method: "POST", url: "/probe", headers: { "x-actor": actor } });

      expect((await send(ACTOR_A)).statusCode).toBe(200);
      expect((await send(ACTOR_A)).statusCode).toBe(200);
      const third = await send(ACTOR_A);
      expect(third.statusCode).toBe(429);
      expect(third.json()).toMatchObject({
        message: expect.stringMatching(/^Too many invitations, retry in \d+ seconds$/),
      });
      expect((await send(ACTOR_B)).statusCode).toBe(200);
    } finally {
      await app.close();
    }
  });
});
