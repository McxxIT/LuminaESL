import "dotenv/config";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./build-app.js";
import { loadEnv } from "./config/env.js";

const env = loadEnv();

// This file is the server entrypoint: Vercel's zero-config Fastify support
// detects `src/index.ts` and stubs `http.Server#listen` while importing it, so
// the module must call `listen()` during evaluation. The `fastify` import above
// is part of that detection contract (the entrypoint file itself must import
// `fastify`) even though only its type is used here.
const app: FastifyInstance = await buildApp({ env });

async function shutdown(signal: string): Promise<void> {
  app.log.info({ signal }, "shutting down");
  await app.close();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

// Deliberately not awaited: on Vercel the stubbed `listen()` never emits
// 'listening', so awaiting the promise would block module evaluation and the
// function would fail on its first request. Locally the listening socket keeps
// the process alive; a genuine bind failure is reported through the catch.
app.listen({ host: env.HOST, port: env.PORT }).catch((error: unknown) => {
  app.log.error(error, "failed to start server");
  process.exit(1);
});
