# syntax=docker/dockerfile:1

# The build context is the repository root: npm workspaces need the root
# lockfile plus both workspace manifests to install.

FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
COPY frontend/package.json ./frontend/package.json
COPY backend/package.json ./backend/package.json
RUN npm ci --workspace @lumina/frontend --include-workspace-root
COPY frontend ./frontend
# API destination for the server-side `/api/v1/*` proxy. `NEXT_PUBLIC_*` values
# are inlined into the client bundle at build time; the API target is only read
# by next.config.ts (server-side), so it can be the internal service hostname.
ARG NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1
ARG API_PROXY_TARGET=http://localhost:4000/api/v1
ARG NEXT_PUBLIC_DEMO_MODE=false
ARG NEXT_PUBLIC_DATA_SOURCE=api
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
    API_PROXY_TARGET=$API_PROXY_TARGET \
    NEXT_PUBLIC_DEMO_MODE=$NEXT_PUBLIC_DEMO_MODE \
    NEXT_PUBLIC_DATA_SOURCE=$NEXT_PUBLIC_DATA_SOURCE
RUN npm run build --workspace @lumina/frontend

FROM node:22-alpine AS runtime
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0
WORKDIR /app
# Monorepo tracing root is the repository root, so the standalone server lives
# at frontend/server.js with node_modules beside it.
COPY --from=builder --chown=node:node /app/frontend/.next/standalone ./
COPY --from=builder --chown=node:node /app/frontend/public ./frontend/public
COPY --from=builder --chown=node:node /app/frontend/.next/static ./frontend/.next/static
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "frontend/server.js"]
