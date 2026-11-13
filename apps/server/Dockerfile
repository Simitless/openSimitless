FROM node:22-alpine
ENV CI=true
RUN corepack enable
WORKDIR /repo

# pnpm fetch needs only the lockfile — dependency download stays cached
# across source changes, and the workspace install below runs offline.
# vendor/ travels with the lockfile because a dependency installed from a
# local tarball is read during fetch, before the source is copied in.
COPY vendor ./vendor
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm fetch

COPY . .
RUN pnpm install --frozen-lockfile --prefer-offline --filter "@simitless/server..."

# The only paths the server writes: uploads (local driver) and application
# snapshots. Created here, owned by `node`, so a *new* named volume mounted
# over them inherits that ownership. A volume created by an older image that
# ran as root does not — docker-compose.prod.yml's `volume-owner` step hands
# those over once.
RUN mkdir -p /data/uploads /data/backups && chown -R node:node /data

WORKDIR /repo/apps/server
# Not root. The source tree stays root-owned and read-only to the process:
# nothing at runtime writes beside the code (tsx caches under /tmp), so a
# compromised request handler cannot rewrite the server it is running in.
USER node
EXPOSE 3001
# Control-plane migrations run on boot; workspace schemas are migrated by the
# one-shot `migrate` service in docker-compose.prod.yml before this starts.
# See db/migrate.ts for why those are a deploy step and not a boot step.
CMD ["./node_modules/.bin/tsx", "src/index.ts"]
