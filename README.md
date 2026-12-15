# Lumina ESL

Monorepo for the Lumina ESL school platform.

```text
.
├── frontend/            # Next.js 16 App Router web app
│   ├── app/
│   ├── public/
│   ├── next.config.ts   # output: "standalone"
│   └── package.json
├── backend/             # Fastify REST API
│   ├── src/
│   │   ├── app.ts
│   │   ├── index.ts
│   │   ├── config/
│   │   ├── db/          # Drizzle schema, migrations, seed, migrator
│   │   ├── lib/
│   │   ├── plugins/
│   │   ├── routes/
│   │   └── types/
│   ├── scripts/         # smoke suite, first-admin bootstrap
│   ├── tests/
│   ├── Dockerfile
│   ├── drizzle.config.ts
│   └── package.json
├── docker-compose.yml       # development profile (log mailer)
├── docker-compose.prod.yml  # production overlay (SMTP + TLS)
├── .github/workflows/ci.yml
├── package.json         # npm workspaces + root scripts
└── package-lock.json
```

## Requirements

- Node.js 22+
- PostgreSQL 15+
- Docker with Compose v2 (only for the container path)

## Local development

```bash
npm install
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

Edit `backend/.env` with your `DATABASE_URL` and a `JWT_SECRET` of at least 32
characters, then create the schema and demo data:

```bash
npm run db:generate
npm run db:migrate
npm run db:seed
```

`frontend/.env.local` sets `NEXT_PUBLIC_API_URL`. The Next app proxies
`/api/v1/*` to that URL server-side, so the browser and the refresh cookie stay
on the same origin. `NEXT_PUBLIC_DEMO_MODE` defaults to `true` (browser-store
demo login, any password). Set it to `false` to sign in through
`POST /auth/login` and restore sessions with the httpOnly refresh cookie.

Run both apps:

```bash
npm run dev          # web on :3000, api on :4000
npm run dev:web
npm run dev:api
```

`GET /health` is DB-free (process liveness). `GET /health/ready` runs `SELECT 1`
and answers `503 {"status":"unavailable"}` when Postgres is unreachable; both
Compose services use it as their healthcheck.

## Docker Compose

Two files: `docker-compose.yml` is the development profile and boots anywhere
with no secrets; `docker-compose.prod.yml` is the production overlay and refuses
to start until every credential is set.

```bash
cp .env.example .env          # optional for dev; required for prod
docker compose up --build     # web :3000, api :4000, db :5433, log mailer
```

The stack is `db` (Postgres 17), a one-shot `migrate` service, `api`, and `web`.
The API waits for the migration to exit 0, so a fresh volume is migrated before
the first request. `NODE_ENV=development` and `MAIL_MAILER=log` are forced, so
nothing is sent by email and invite links are surfaced to admins in the UI.

Production-shaped run:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

The overlay requires `POSTGRES_PASSWORD`, `JWT_SECRET`, `CORS_ORIGIN`,
`APP_URL`, `MAIL_HOST`, `MAIL_ENCRYPTION` and `MAIL_FROM_ADDRESS` (Compose fails
loudly when one is missing), sets `NODE_ENV=production`, and enables SMTP.

> **TLS is required in production.** The refresh cookie is `Secure` when
> `NODE_ENV=production`, so terminate TLS in front of `web`. The browser only
> calls the web origin: `frontend/next.config.ts` proxies `/api/v1/*` to the
> Fastify API, which keeps the refresh cookie first-party (`SameSite=Lax`).
> Do not point the browser directly at a different API origin; cross-site
> cookies are blocked by browsers and the session cannot refresh. If a proxy you
> control is in front of the API, set `TRUST_PROXY` to its IP/CIDR list; a hop
> count is rejected because Fastify fails closed on hop-only trust. Leave it
> `false` otherwise.

Create the first admin on an empty database (it refuses once an admin exists):

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml run --rm api \
  node backend/dist/bootstrap-admin.mjs admin@your-school.edu "Admin Name"
```

The account is created `invited` with no password and receives the same
72-hour set-password invitation an admin sends from the UI. The command never
prints the token, the link, or a password.

### Compose environment variables

| Variable | Default (dev) | Required (prod) | Purpose |
| --- | --- | --- | --- |
| `POSTGRES_USER` / `POSTGRES_DB` | `lumina` | `lumina` | Database name and owner |
| `POSTGRES_PASSWORD` | `lumina` | yes | Database password, embedded in `DATABASE_URL` |
| `POSTGRES_PORT` | `5433` | `5433` | Host port for Postgres |
| `JWT_SECRET` | dev placeholder | yes | Access-token signing key, 32+ characters |
| `CORS_ORIGIN` | `http://localhost:3000` | yes | Allowed browser origins (never `*`) |
| `APP_URL` | `http://localhost:3000` | yes | Public web origin for invite links |
| `API_PROXY_TARGET` | `http://api:4000/api/v1` | build arg | Server-side proxy target for `/api/v1/*`; the browser never calls it directly |
| `RATE_LIMIT_MAX` / `AUTH_RATE_LIMIT_MAX` | `300` / `30` | no | Per-minute limits; production rejects values above `1000` |
| `TRUST_PROXY` | `false` | no | Trust `X-Forwarded-For` from a known proxy |
| `MAIL_*` | `MAIL_MAILER=log` | yes | SMTP host, port, credentials, encryption, from address |
| `INVITE_SEND_MAX_PER_HOUR` | `20` | no | Mail-sending invitations per actor per hour |

Images are built from the repository root. `.dockerignore` excludes `**/.env*`,
so `frontend/.env.local` (`NEXT_PUBLIC_DEMO_MODE=true`) can never be baked into a
production image; `NEXT_PUBLIC_*` values arrive as build args instead.

## CI

`.github/workflows/ci.yml` runs four jobs on pushes to `developing`/`main` and
on pull requests:

| Job | What it proves |
| --- | --- |
| `static` | `npm ci`, typecheck, lint, unit tests (no database) |
| `integration` | Postgres 17 service, `db:migrate`, `db:seed`, full smoke suite |
| `e2e` | Postgres 17 service, fresh seed, Playwright API + demo suites |
| `images` | merged Compose config, both image builds, `.env.local` absent from the web image |

The `images` job is the authoritative Docker proof: it builds both images and
asserts the API image contains the three bundles plus `dist/migrations`. The
pipeline deliberately does not run `docker compose up`; container networking and
volume ownership are exercised by the deployment, not by CI.

## Root scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Runs frontend and backend together |
| `npm run build` | Builds the frontend (standalone) and typechecks the backend |
| `npm run typecheck` | Typechecks every workspace |
| `npm run lint` | Lints every workspace |
| `npm run test` | Runs every workspace's unit tests |
| `npm run smoke` | Runs the API smoke suite against a migrated, seeded database |
| `npm run e2e` | Runs the Playwright API and demo suites |
| `npm run db:generate` | Generates Drizzle SQL migrations |
| `npm run db:migrate` | Applies migrations with `drizzle-kit` (development) |
| `npm run db:seed` | Seeds demo accounts and content |
| `npm run db:reset` | **Destructive:** truncates all tables, then migrates and seeds (local only) |
| `npm run db:studio` | Opens Drizzle Studio |

Backend-only helpers:

| Script | Description |
| --- | --- |
| `npm run db:migrate:runtime --workspace @lumina/backend` | Applies migrations with the production `drizzle-orm` migrator (no `drizzle-kit`) |
| `npm run admin:bootstrap --workspace @lumina/backend -- <email> [name]` | Creates the first admin and emails the invitation |
| `npm run jobs:notify --workspace @lumina/backend` | Sends due notification emails (`jobs:notify:dry` prints the plan instead) |
| `npm run build:bundle --workspace @lumina/backend` | Bundles `index`, `migrate`, `bootstrap-admin` and `notify` into `dist/` |

## API

Base URL: `http://localhost:4000/api/v1` (`GET /health` and `GET /health/ready`
sit at the root).

| Area | Endpoints |
| --- | --- |
| Auth | `POST /auth/register` (retained; always `403` — accounts are invite-only), `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me` |
| Users | `GET/POST /users`, `GET/PATCH/DELETE /users/:id` |
| Students | `GET /students`, `GET/PATCH /students/:id` |
| Teachers | `GET /teachers`, `GET/PATCH /teachers/:id` |
| Courses | `GET/POST /courses`, `GET/PATCH/DELETE /courses/:id`, unit and lesson-plan sub-routes |
| Enrollments | `GET/POST /enrollments`, `PATCH /enrollments/:id` |
| Lessons | `GET/POST /lessons`, `GET/PATCH /lessons/:id`, `POST /lessons/:id/complete`, `POST /lessons/:id/ratings` |
| Bookings | `GET/POST /bookings/slots`, `DELETE /bookings/slots/:id`, `POST /bookings` |
| Requests | `GET/POST /requests`, `POST /requests/:id/review` |
| Assignments | `GET/POST /assignments`, `POST /assignments/:id/submit`, `POST /assignments/:id/review` |
| Credits | `GET /credits`, `GET /credits/balance/:studentId`, `POST /credits` |
| Notifications | `GET /notifications`, `GET/PATCH /notifications/state` |
| Jobs | `GET /jobs/notify` (secret-guarded; `404` until configured) |
| Uploads | `POST /uploads`, `GET /uploads/:id`, `GET /uploads/:id/download` |
| Settings | `GET/PATCH /settings` |
| Branding | `GET /branding`, `GET /branding/logo` (public; `404` until a logo is uploaded), `POST/DELETE /settings/logo` (admin), `GET /settings/logo` (compatibility alias for the same public bytes) |
| School | `GET /school/bootstrap` |

Authentication uses a short-lived JWT access token in the `Authorization:
Bearer <token>` header and an httpOnly refresh cookie scoped to
`/api/v1/auth`.

## Notification emails

Lesson reminders (24 hours and 1 hour before), teacher new-booking alerts, and
the Monday weekly summary send through the same mailer as invitations and
password resets. The job resolves naive lesson wall clocks in `JOBS_TIMEZONE`
(default `Asia/Singapore`) and records every successful send in
`email_deliveries`, so re-running it cannot send the same lesson or week twice.
A failed send writes no delivery row and is retried on the next run.

Run it manually or on a schedule:

```sh
npm run jobs:notify       # sends due emails, then records them
npm run jobs:notify:dry   # prints counts and targets, sends nothing
```

`--limit N` and `--kind <kind>` still work when the script is run directly
(`npx tsx scripts/notify.ts --limit 10` inside `backend/`). npm 11.3 parses a
flag after a single `--` as its own option, so prefer the named scripts.

`GET /api/v1/jobs/notify` is the scheduler entrypoint. It is a `404` unless
`JOBS_SECRET` or `CRON_SECRET` is set, and a `401` for a missing/wrong secret.
It accepts `Authorization: Bearer <secret>` (Vercel Cron's form) or
`x-jobs-secret: <secret>`.

Vercel's Hobby plan rejects any cron that runs more than once a day, so
`backend/vercel.json` declares `0 0 * * *` (daily at 00:00 UTC, 08:00 in
`Asia/Singapore`) instead of the hourly tick the reminder windows want. A daily
run alone is not enough for the 1-hour reminders: their window is only
`[now+30m, now+90m]`, so a lesson has to start within about an hour of 00:00 UTC
to be caught, and the 24-hour pass is equally narrow (`[now+23h, now+25h]`).
Lessons outside those slices are skipped, not delayed — the planner matches the
window, it does not drain a queue.

`.github/workflows/notify-hourly.yml` restores the hourly cadence for
deployments that cannot use Vercel Pro. It calls the same route every hour at
`5 * * * *` and is inert until the repository has both `LUMINA_API_URL`
(`vars`) and `JOBS_SECRET` (`secrets`) configured, so forks and preview
deployments stay quiet. Any external scheduler works the same way
(cron-job.org, an uptime monitor, a host cron). Because every send is recorded
in `email_deliveries`, the daily Vercel cron and the hourly external caller can
coexist without sending duplicates; whichever runs first claims the row.

Reminders are email-only; SMTP is never exercised by tests or smoke runs
(`NODE_ENV=test` refuses the SMTP mailer).

## Demo accounts

The API seed and the browser demo use the same accounts. After `npm run db:seed`,
every API account uses the password `Password123!`; the browser demo accepts any
non-empty password. This password applies to the seeded dev accounts only, and
the seed refuses to run with `NODE_ENV=production`. Accounts created in the app
(by an admin, a manager, or the one-time import) start as `invited` and get a
single-use set-password link by email (72 hours); in development the backend
logs mail instead of sending it, and an admin sees a copyable link.

| Role | Name | Email |
| --- | --- | --- |
| Admin | Jamie Smith | `admin@lumina.school` |
| Manager | Priya Raman | `manager@lumina.school` |
| Manager | Marco Bianchi | `manager2@lumina.school` |
| Teacher | Alex Johnson | `teacher@lumina.school` |
| Student | Mia Chen | `student@lumina.school` |

The API seed creates these identities and their profile links plus a small
course/lesson dataset the e2e suite depends on.

`npm run db:reset` is destructive: it truncates every Lumina table, then runs
migrations and the seed. It refuses to run when `NODE_ENV=production`.

## Notes

- The frontend authenticates through `/auth/*` when `NEXT_PUBLIC_DEMO_MODE=false`
  (access token in memory, refresh cookie httpOnly). The Next app proxies
  `/api/v1/*` to the backend so the cookie stays first-party. School data still
  comes from the browser-side store (`frontend/app/lib/school`); replace the
  store adapter module by module as endpoints come online.
- `uploads/` is git-ignored. Attachment bytes go through
  `backend/src/lib/storage.ts`, which is env-driven: Supabase Storage is the
  primary backend for hosted deployments (Vercel now, the dedicated host
  later), and local disk is opt-in for development and the Compose stack
  (`STORAGE_DRIVER=local` + `UPLOAD_DIR`, a named volume). Set `SUPABASE_URL`
  and `SUPABASE_SERVICE_ROLE_KEY` (leave `STORAGE_DRIVER` unset to auto-detect)
  and configure the `avatars` and `uploads` buckets. Avatars use a public URL
  when `SUPABASE_AVATAR_PUBLIC=true` (public bucket) and the authenticated
  `/users/:id/avatar` route otherwise; private uploads are always streamed
  through the authorized `/uploads/:id/download` route. Serverless filesystems
  are read-only, so a deployment with no storage credentials answers 503
  instead of failing with `ENOENT`. Uploads are capped at 4 MB to stay under
  Vercel's 4.5 MB function request-body limit while it is the temporary host.
- The rate limiter and the invite budget are per-process, in-memory stores:
  correct for the single API container this repository ships, but a multi-replica
  deployment needs a shared store.
