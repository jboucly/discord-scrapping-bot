FROM node:26.14.0 AS base

# Install Chromium and dependencies
RUN apt-get update && apt-get install -y \
	chromium \
	libatk-bridge2.0-0 \
	libatk1.0-0 \
	libcups2 \
	libdbus-1-3 \
	libgdk-pixbuf-2.0-0 \
	libnss3 \
	libx11-xcb1 \
	libxrandr2 \
	libxss1 \
	libxtst6 \
	&& rm -rf /var/lib/apt/lists/*

# Use the system Chromium installed above (can be overridden with --env-file)
ENV CHROME_BIN=/usr/bin/chromium

# Corepack is no longer bundled with Node 25+, install pnpm directly
RUN npm install -g pnpm@12.26.0

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

RUN pnpm install --frozen-lockfile

COPY . .

RUN pnpm db:generate \
	&& pnpm build

EXPOSE $PORT

CMD ["pnpm", "start"]
