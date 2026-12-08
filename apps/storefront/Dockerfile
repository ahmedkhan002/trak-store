FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/storefront/package.json apps/storefront/

RUN npm ci --workspace=packages/shared --workspace=apps/storefront --include-workspace-root

COPY packages/shared packages/shared
COPY apps/storefront apps/storefront

RUN DOCKER_BUILD=1 npm run build --workspace=packages/shared && DOCKER_BUILD=1 npm run build --workspace=apps/storefront

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/apps/storefront/.next/standalone ./
COPY --from=builder /app/apps/storefront/.next/static ./apps/storefront/.next/static
COPY --from=builder /app/apps/storefront/public ./apps/storefront/public

EXPOSE 3001
ENV PORT=3001
CMD ["node", "apps/storefront/server.js"]
