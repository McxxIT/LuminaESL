# syntax=docker/dockerfile:1

# The build context is the repository root: npm workspaces need the root
# lockfile plus both workspace manifests to install.

FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/package.json
COPY frontend/package.json ./frontend/package.json
RUN npm ci --workspace @lumina/backend --include-workspace-root
COPY backend ./backend
RUN npm run build:bundle --workspace @lumina/backend

FROM node:22-alpine AS runtime
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4000 \
    UPLOAD_DIR=/app/uploads
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/package.json
COPY frontend/package.json ./frontend/package.json
# Production dependencies only: the bundle keeps packages external, so fastify,
# drizzle, postgres and friends are resolved from /app/node_modules at runtime.
RUN npm ci --omit=dev --workspace @lumina/backend --include-workspace-root \
 && mkdir -p /app/uploads \
 && chown -R node:node /app
COPY --from=builder --chown=node:node /app/backend/dist ./backend/dist
# The bundled migrator resolves ./migrations relative to dist/migrate.mjs.
COPY --from=builder --chown=node:node /app/backend/src/db/migrations ./backend/dist/migrations
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 4000) + '/health/ready').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "backend/dist/index.mjs"]
