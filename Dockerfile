# syntax=docker/dockerfile:1

# =========================
# Stage 1: Dependencies
# =========================
FROM node:22-alpine AS deps

RUN apk add --no-cache libc6-compat

WORKDIR /app

COPY package.json package-lock.json ./

RUN npm ci && npm cache clean --force


# =========================
# Stage 2: Build
# =========================
FROM node:22-alpine AS builder

WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules

COPY . .

ARG NEXT_PUBLIC_CONVEX_URL
ARG NEXT_PUBLIC_CONVEX_SITE_URL
ARG APP_URL
ARG DEPLOY_CONVEX=false

ENV NEXT_PUBLIC_CONVEX_URL=${NEXT_PUBLIC_CONVEX_URL}
ENV NEXT_PUBLIC_CONVEX_SITE_URL=${NEXT_PUBLIC_CONVEX_SITE_URL}
ENV APP_URL=${APP_URL}

ENV NEXT_TELEMETRY_DISABLED=1

# Mount the deploy key only for this step so it is not expanded in build logs.
RUN --mount=type=secret,id=CONVEX_DEPLOY_KEY,env=CONVEX_DEPLOY_KEY \
    if [ "${DEPLOY_CONVEX}" = "true" ]; then \
      : "${CONVEX_DEPLOY_KEY:?DEPLOY_CONVEX=true requires the CONVEX_DEPLOY_KEY build secret}"; \
      npm run build:convex; \
    else \
      npm run build; \
    fi


# =========================
# Stage 3: Production
# =========================
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

RUN addgroup --system --gid 1001 nodejs \
    && adduser --system --uid 1001 nextjs


COPY --from=builder /app/public ./public

COPY --from=builder /app/.next/standalone ./

COPY --from=builder /app/.next/static ./.next/static


RUN chown -R nextjs:nodejs /app


USER nextjs


# Next.js internal container port
EXPOSE 3000


ENV PORT=3000
ENV HOSTNAME=0.0.0.0


HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
    CMD wget --no-verbose --tries=1 -O /dev/null http://127.0.0.1:3000/api/health || exit 1


CMD ["node", "server.js"]
