# syntax=docker/dockerfile:1
# Production image for the Hikma Health server.
#
# Build from the repository root (the pnpm workspace), not from apps/server:
#   docker build -f apps/server/Dockerfile -t hikma-health-server .
#
# On start the container runs `pnpm run server:start` (`just start-server`):
#   1. Kysely migrations (`@hikmahealth/database` migrate-latest) — idempotent
#   2. user-permissions recovery
#   3. setup-token announcement
#   4. the built Nitro server
# A failed migration aborts boot. The process listens on $PORT (default 3000)
# and on 0.0.0.0 so the port publish reaches it.
#
# Start does not set a Node heap. `--max-old-space-size=5120` is only the
# `vite build` script in apps/server/package.json. Migrations are SQL.
# A 2 GiB host can boot this image. Building the image still runs Vite
# and needs more than 2 GiB (or swap). No runtime NODE_OPTIONS cap: Node
# sizes its heap from the container limit, and a 5 GiB cap would not fit.
#
# `pnpm run` on pnpm 12 reinstalls the workspace when node_modules does not
# match the full lockfile. This image installs only the server closure and
# then deletes the other apps, so that check would try to reach the registry
# during boot. pnpm_config_verify_deps_before_run=false skips it. Dependencies
# are already installed at build time.
#
# Required at runtime: DATABASE_URL. Every variable the server reads is listed
# in .env.example at the repo root and in apps/server/.env.example. A local
# Postgres container has no TLS; set
# `?sslmode=disable` (or DB_SSLMODE=disable). A non-loopback Docker hostname
# would otherwise negotiate TLS in production.

ARG NODE_VERSION=24.14.0

FROM node:${NODE_VERSION}-bookworm-slim AS base
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/*
ENV PNPM_HOME="/pnpm" \
    PATH="/pnpm:$PATH" \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable && corepack prepare pnpm@12.6.0 --activate
WORKDIR /app

FROM base AS build
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 make g++ git \
    && rm -rf /var/lib/apt/lists/*
COPY . .
# lefthook's prepare script expects a git checkout. The build context excludes
# .git, so create an empty repository instead of installing hooks from history.
RUN git init -q
# The server closure plus the workspace root. Root devDependencies provide
# `just` and `dotenvx`, which `pnpm run server:build` and `server:start` call.
# NODE_ENV must not be production here: pnpm would omit the Vite toolchain.
RUN NODE_ENV=development pnpm install --frozen-lockfile \
        --filter "hikma-health-server..." \
        --filter "."
RUN pnpm run server:build
# Boot scripts execute TypeScript from apps/server and database/ via tsx, so
# that source stays. The other apps are not imported by the server.
RUN rm -rf apps/mobile apps/local-hub apps/aiproxy \
        apps/server/tests apps/server/e2e \
        apps/server/playwright-report apps/server/test-results \
        .git

FROM base AS runtime
# `corepack prepare` in the base image stores pnpm under /root/.cache.
# The process runs as `node`. Without a shared cache, corepack downloads
# pnpm into that user's home on first use, so a registry blip aborts boot.
USER root
ENV COREPACK_HOME=/opt/corepack
RUN mkdir -p "$COREPACK_HOME" \
    && cp -a /root/.cache/node/corepack/. "$COREPACK_HOME"/ \
    && chown -R node:node "$COREPACK_HOME"
COPY --from=build --chown=node:node /app /app
# The first pnpm invocation downloads the standalone binary
# (@pnpm/exe) into COREPACK_HOME. Do that here so boot does not need the
# registry. `node` must own the cache; the process drops to that user below.
RUN pnpm -v \
    && chown -R node:node "$COREPACK_HOME"
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    pnpm_config_verify_deps_before_run=false
EXPOSE 3000
USER node
HEALTHCHECK --start-period=120s --interval=10s --timeout=5s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/rpc/heartbeat').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["pnpm", "run", "server:start"]
