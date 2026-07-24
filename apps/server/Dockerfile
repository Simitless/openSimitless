FROM node:22-alpine
ENV CI=true
RUN corepack enable
WORKDIR /repo

# pnpm fetch needs only the lockfile — dependency download stays cached
# across source changes, and the workspace install below runs offline.
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm fetch

COPY . .
RUN pnpm install --frozen-lockfile --prefer-offline --filter "@simitless/server..."

WORKDIR /repo/apps/server
EXPOSE 3001
# Migrations run on boot (idempotent), then the server starts.
CMD ["./node_modules/.bin/tsx", "src/index.ts"]
