# syntax=docker/dockerfile:1.7
# ── Stage 1: Install production dependencies (ioredis + pg for Redis Cluster & PostgreSQL) ──
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json ./
ARG INSTALL_PROD_DEPS=true
RUN if [ "$INSTALL_PROD_DEPS" = "true" ]; then \
      npm install --omit=dev --no-audit --no-fund; \
    else \
      mkdir -p node_modules; \
    fi

# ── Stage 2: Minimal hardened runtime image ──
FROM node:22-alpine AS runtime
WORKDIR /app

# Create non-root user (UID/GID 10001 matches K8s restricted PodSecurityContext)
RUN addgroup -g 10001 -S appgroup \
 && adduser -u 10001 -S appuser -G appgroup \
 && mkdir -p /app/data /tmp \
 && chown -R appuser:appgroup /app /tmp

COPY --from=deps --chown=appuser:appgroup /app/node_modules ./node_modules
COPY --chown=appuser:appgroup package.json ./
COPY --chown=appuser:appgroup index.html rma.html clients-details.html ./
COPY --chown=appuser:appgroup clients-details.css glass-ui.css ./
COPY --chown=appuser:appgroup auth.js site-data.js clients-details.js tech-fx.js ./
COPY --chown=appuser:appgroup manifest.webmanifest robots.txt sitemap.xml ./
COPY --chown=appuser:appgroup assets ./assets
COPY --chown=appuser:appgroup server ./server

USER 10001:10001

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080 \
    DATA_DIR=/app/data \
    SHUTDOWN_DRAIN_MS=5000

EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/api/health/live || exit 1

CMD ["node", "server/index.js"]
