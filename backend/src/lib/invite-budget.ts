import type { FastifyInstance, FastifyRequest } from "fastify";
import type { Env } from "../config/env.js";
import { AppError } from "./errors.js";
import type { TokenPayload } from "../types/fastify.js";

export const DEFAULT_INVITE_SEND_MAX_PER_HOUR = 20;

/** Resolve the cap in code: the env schema deliberately has no zod default. */
export function resolveInviteSendMax(
  env: Pick<Env, "INVITE_SEND_MAX_PER_HOUR">,
): number {
  return env.INVITE_SEND_MAX_PER_HOUR ?? DEFAULT_INVITE_SEND_MAX_PER_HOUR;
}

/** One bucket per authenticated actor; a missing principal shares one bucket. */
export function inviteBudgetKey(request: FastifyRequest): string {
  const user = request.user as TokenPayload | undefined;
  return user?.sub ? `invite:${user.sub}` : "invite:anonymous";
}

export type InviteBudget = (request: FastifyRequest) => Promise<void>;

/**
 * Shared per-actor invitation budget. `app.createRateLimit` uses the same
 * in-memory store as the global limiter but is not subject to its
 * "already ran" request flag, so it can be called from a handler after the
 * global hook. Call it only when an invite is actually issued.
 */
export function createInviteBudget(
  app: FastifyInstance,
  max: number = DEFAULT_INVITE_SEND_MAX_PER_HOUR,
): InviteBudget {
  const limiter = app.createRateLimit({
    max,
    timeWindow: "1 hour",
    keyGenerator: inviteBudgetKey,
  });
  return async (request) => {
    const result = await limiter(request);
    if (!result.isAllowed && result.isExceeded) {
      throw new AppError(
        429,
        "RATE_LIMITED",
        `Too many invitations, retry in ${result.ttlInSeconds} seconds`,
      );
    }
  };
}
