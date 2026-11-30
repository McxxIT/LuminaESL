---
name: note:compose-boot-verification
description: "Backlog: docker compose up has never been executed — container networking, uploads volume ownership, the production TLS login path and the images themselves are unproven"
date: 27-11-26
feature: launch-readiness
---

# Docker Compose boot verification

status: BLOCKED — no Docker host is available, so `docker compose up` has never run, anywhere
reason: Docker is not installed on the development machine (`docker`, `docker-compose`, `podman` and `nerdctl` are all absent) and the user declined installing Docker Desktop. Decision D7 moved the Docker proof into the CI `images` job, which validates the merged config and builds both images but deliberately does **not** boot the stack — that job is green (run `46216925296`, 29-11-26), so only the *running* half is left.
item: Phase 06 known gaps 1, 4 and 8
priority: MEDIUM. The images are the v1 delivery vehicle; nothing has ever served a request from one.

## What is proven, and what is not

Proven locally, without Docker:

- `npm run build:bundle` emits the three entrypoints; `node dist/index.mjs` boots and answers `/health` 200 and `/health/ready` 503 on an unreachable DB.
- `node dist/migrate.mjs` applies 8/8 migrations to an empty database and is idempotent.
- `node dist/bootstrap-admin.mjs` creates an `invited` admin, prints no secret, and refuses on a second run.
- `next build` with `output: "standalone"` emits `.next/standalone/frontend/server.js` and `node` serves `/` from it.

Proven in CI: run `46216925296` (29-11-26) ran the merged `docker compose config`, built both images, and asserted that the API image holds the three bundles plus `dist/migrations` and the web image holds `server.js` with no `.env.local`. The images therefore **build** and their contents are correct.

Never proven anywhere:

1. **Container networking.** `api` reaching `db` by service name, `web` reaching `api`, and the browser reaching `NEXT_PUBLIC_API_URL` — the build arg defaults to `http://localhost:4000/api/v1`, which is only right when the API port is published on the same host.
2. **Uploads volume ownership.** The runtime stage chowns `/app/uploads` to `node` before `USER node`, but a freshly created named volume can still mount root-owned. This is the classic `EACCES` on first upload.
3. **The migration gate.** `depends_on: migrate: service_completed_successfully` plus the `db` healthcheck is correct on paper; nothing has watched it order correctly on a cold volume.
4. **The production profile's TLS login path.** `secure: NODE_ENV === "production"` means the refresh cookie needs https. Nothing terminates TLS in the Compose file; the README says the operator must. No login has ever completed against the production overlay.
5. **Real SMTP from a container.** Every gate uses `log`/`array`.
6. **Image size, cold start and the HEALTHCHECK timing** (`start-period: 20s` for the API, `15s` for the web).

## How to close it

- On a machine with Docker: `docker compose up --build` on the development profile, then confirm `/health/ready` is 200, log in as the seeded user, upload a file (proves the volume), and `docker compose down -v`.
- Then the production overlay with real SMTP and a TLS terminator in front: `docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d`, run `bootstrap-admin`, complete a set-password link, log in, and confirm the refresh cookie is `Secure`.
- Record the result here and in the Phase 06 report; only then can known gaps 1, 4 and 8 be closed.

## Next step

Runs when a Docker host is available. Until then, treat the images as built-but-unbooted and do not describe the stack as "verified running".
