# QR Anvil - Next.js standalone image for Coolify.
#
# NEXT_PUBLIC_* values are inlined into the client bundle at build time.
# Pass them as --build-arg (in Coolify: mark each variable
# "Available at build time"). Runtime secrets (DATABASE_URL,
# CLERK_SECRET_KEY, ...) are read from the container environment.
#
# On start the container runs `prisma migrate deploy` and then the server.

# ---------- deps ----------
FROM node:24-alpine AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# ---------- builder ----------
FROM node:24-alpine AS builder
RUN apk add --no-cache libc6-compat
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ARG NEXT_PUBLIC_SITE_URL=https://qr-anvil.com
ARG NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
ARG NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
ARG NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
ARG NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL=/dashboard
ARG NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL=/dashboard
ARG NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION=
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=$NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY \
    NEXT_PUBLIC_CLERK_SIGN_IN_URL=$NEXT_PUBLIC_CLERK_SIGN_IN_URL \
    NEXT_PUBLIC_CLERK_SIGN_UP_URL=$NEXT_PUBLIC_CLERK_SIGN_UP_URL \
    NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL=$NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL \
    NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL=$NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL \
    NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION=$NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION \
    NEXT_TELEMETRY_DISABLED=1

# Generates the Prisma client (src/generated/prisma) and builds the app.
# The database is not needed at build time.
RUN npm run build

# ---------- migrator ----------
# A small, self-contained copy of the Prisma CLI so the runtime image can
# apply migrations without the full node_modules of the app. The stage gets
# the app lock file and a package.json with only prisma and dotenv (at the
# versions of the lock file) and the npm overrides of the app. npm install
# then keeps the locked version of each package and drops the rest, so
# production runs the same Prisma packages as CI and local builds.
FROM node:24-alpine AS migrator
RUN apk add --no-cache libc6-compat
WORKDIR /migrate
COPY prisma ./prisma
COPY prisma.config.ts ./prisma.config.ts
COPY package.json /tmp/app/package.json
COPY package-lock.json ./package-lock.json
RUN node -e ' \
      const app = require("/tmp/app/package.json"); \
      const lock = require("./package-lock.json").packages; \
      const pin = (name) => lock["node_modules/" + name].version; \
      require("fs").writeFileSync("package.json", JSON.stringify({ \
        name: "qr-anvil-migrator", \
        private: true, \
        dependencies: { prisma: pin("prisma"), dotenv: pin("dotenv") }, \
        overrides: app.overrides || {}, \
      }, null, 2)); \
    ' \
    && npm install --no-audit --no-fund --omit=dev \
    && rm -rf /tmp/app

# ---------- runner ----------
FROM node:24-alpine AS runner
RUN apk add --no-cache libc6-compat
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
RUN addgroup -S -g 1001 nodejs && adduser -S -u 1001 -G nodejs nextjs

COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=migrator --chown=nextjs:nodejs /migrate /migrate
COPY --chown=nextjs:nodejs docker-entrypoint.sh /app/docker-entrypoint.sh
RUN chmod +x /app/docker-entrypoint.sh

USER nextjs
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
ENTRYPOINT ["/app/docker-entrypoint.sh"]
CMD ["node", "server.js"]
