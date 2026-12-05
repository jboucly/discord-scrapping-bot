FROM node:26.14.0-slim AS base

# Corepack is no longer bundled with Node 25+, install pnpm directly
RUN npm install -g pnpm@12.26.0

# Puppeteer uses the system Chromium of the runtime stage, skip its own Chrome download
ENV PUPPETEER_SKIP_DOWNLOAD=true

WORKDIR /app

# ---------------------------------------------------------------------------
# Build stage: all dependencies, Prisma client generation and TypeScript build
# ---------------------------------------------------------------------------
FROM base AS build

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm db:generate \
	&& pnpm build

# ---------------------------------------------------------------------------
# Runtime stage: Chromium, production dependencies and compiled code only
# ---------------------------------------------------------------------------
FROM base AS runtime

# Chromium pulls its own libraries; recommended packages are not needed headless
RUN apt-get update \
	&& apt-get install -y --no-install-recommends chromium fonts-liberation \
	&& rm -rf /var/lib/apt/lists/*

# Production dependencies only (the prisma CLI is kept to apply migrations)
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile --prod \
	&& pnpm store prune

COPY --from=build /app/dist ./dist
COPY prisma ./prisma
COPY prisma.config.ts ./

# NODE_ENV=production enables --no-sandbox for Chromium running as root (see PuppeteerUtils)
ENV NODE_ENV=production \
	CHROME_BIN=/usr/bin/chromium

# Run node directly so it receives stop signals (docker stop)
CMD ["node", "dist/index.js"]
