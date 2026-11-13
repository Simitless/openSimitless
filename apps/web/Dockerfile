FROM node:22-alpine AS build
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
RUN pnpm install --frozen-lockfile --prefer-offline --filter "@simitless/web..."
RUN pnpm --filter @simitless/web build

FROM nginx:alpine
COPY docker/nginx/web.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
