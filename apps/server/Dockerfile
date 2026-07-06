FROM node:22-alpine
RUN corepack enable
WORKDIR /repo

# Install with just the manifests first for layer caching.
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY apps/server/package.json apps/server/
COPY packages/core/package.json packages/core/
COPY packages/plugin-sdk/package.json packages/plugin-sdk/
COPY plugins/field-text/package.json plugins/field-text/
COPY plugins/field-number/package.json plugins/field-number/
RUN pnpm install --frozen-lockfile --filter "@simitless/server..."

COPY packages packages
COPY plugins plugins
COPY apps/server apps/server

WORKDIR /repo/apps/server
EXPOSE 3001
# Migrations run on boot (idempotent), then the server starts.
CMD ["./node_modules/.bin/tsx", "src/index.ts"]
