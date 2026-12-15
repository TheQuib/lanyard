# syntax=docker/dockerfile:1

FROM node:24-bookworm-slim AS build
WORKDIR /app
# Toolchain in case better-sqlite3 has no prebuilt binary for this platform.
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Set by the release workflow; shown in the app and at /healthz.
ARG APP_VERSION=""
ARG APP_COMMIT=""
RUN APP_VERSION="$APP_VERSION" APP_COMMIT="$APP_COMMIT" npm run build && npm prune --omit=dev

FROM node:24-bookworm-slim
ARG APP_VERSION=""
ARG APP_COMMIT=""
LABEL org.opencontainers.image.title="Lanyard" \
      org.opencontainers.image.source="https://github.com/TheQuib/lanyard" \
      org.opencontainers.image.version="$APP_VERSION" \
      org.opencontainers.image.revision="$APP_COMMIT"
WORKDIR /app
# Security: take the base image's pending OS fixes, and drop npm, npx and corepack.
# The app runs with plain `node`, and npm's bundled packages are a common source of advisories.
RUN apt-get update && apt-get upgrade -y --no-install-recommends && rm -rf /var/lib/apt/lists/* \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
ENV NODE_ENV=production \
    DATA_DIR=/data \
    PORT=3000 \
    BODY_SIZE_LIMIT=50M
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/build ./build
COPY --from=build /app/drizzle ./drizzle
COPY --from=build /app/server.js ./
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:3000/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
