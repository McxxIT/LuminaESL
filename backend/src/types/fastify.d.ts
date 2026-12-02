import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { preHandlerHookHandler } from "fastify";
import type * as schema from "../db/schema.js";
import type { Env } from "../config/env.js";
import type { Mailer } from "../lib/mailer.js";
import type { Role } from "../lib/roles.js";
import type { ObjectStorage } from "../lib/storage.js";

export type TokenPayload = {
  sub: string;
  role: Role;
  email: string;
};

declare module "fastify" {
  interface FastifyInstance {
    config: Env;
    mailer: Mailer;
    storage: ObjectStorage;
    db: PostgresJsDatabase<typeof schema>;
    authenticate: preHandlerHookHandler;
    requireRole: (
      roles: Role | Role[],
    ) => preHandlerHookHandler;
  }
}

declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: TokenPayload;
    user: TokenPayload;
  }
}
