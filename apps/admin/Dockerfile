FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/admin/package.json apps/admin/

RUN npm ci --workspace=packages/shared --workspace=apps/admin --include-workspace-root

COPY packages/shared packages/shared
COPY apps/admin apps/admin

RUN DOCKER_BUILD=1 npm run build --workspace=packages/shared && DOCKER_BUILD=1 npm run build --workspace=apps/admin

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/apps/admin/.next/standalone ./
COPY --from=builder /app/apps/admin/.next/static ./apps/admin/.next/static

EXPOSE 3002
ENV PORT=3002
CMD ["node", "apps/admin/server.js"]
