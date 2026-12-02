# syntax=docker/dockerfile:1
ARG NODE_VERSION=24-bookworm-slim
FROM node:${NODE_VERSION} AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
COPY scripts/restore-portable-bins.mjs ./scripts/restore-portable-bins.mjs
RUN --mount=type=cache,target=/root/.npm PORTABLE_BINS_RESTORING=1 npm ci --no-audit --no-fund

FROM node:${NODE_VERSION} AS builder
WORKDIR /app
COPY --from=dependencies /app/node_modules ./node_modules
COPY . .
ENV NEXT_STANDALONE=1 NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:${NODE_VERSION} AS libtv
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl unzip bash && rm -rf /var/lib/apt/lists/*
COPY deploy/cloud/install-libtv.mjs /tmp/install-libtv.mjs
RUN node /tmp/install-libtv.mjs /usr/local/bin/libtv

FROM node:${NODE_VERSION} AS runner
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1 LIBTV_BIN=/usr/local/bin/libtv HOME=/home/node
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=libtv /usr/local/bin/libtv /usr/local/bin/libtv
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/public ./public
# The detached observer must remain available after the HTTP request returns.
COPY --from=builder --chown=node:node /app/scripts/run-video-generation.mjs ./scripts/run-video-generation.mjs
RUN install -d -o node -g node /home/node/.jingzuo-workbench && mkdir -p /app/data /app/public/generated-images /app/public/workspace-assets /home/node/.libtv && chown -R node:node /app/data /app/public/generated-images /app/public/workspace-assets /home/node/.libtv
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
