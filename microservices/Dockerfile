# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim AS dependencies
WORKDIR /app
COPY microservices/runtime-package/package.json microservices/runtime-package/package-lock.json ./
RUN npm ci --include=dev --no-audit --no-fund

FROM dependencies AS build
COPY src/modules/alojamientos/canonical-contract.ts src/modules/alojamientos/canonical-router.ts ./src/modules/alojamientos/
COPY scripts/build-microservices.cjs ./scripts/build-microservices.cjs
RUN node scripts/build-microservices.cjs

FROM dependencies AS production-dependencies
RUN npm prune --omit=dev --ignore-scripts --no-audit --no-fund && npm cache clean --force

FROM node:22-bookworm-slim AS runtime
ARG SERVICE_NAME=gateway
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080 SERVICE_NAME=${SERVICE_NAME}
WORKDIR /app
COPY --from=production-dependencies --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=production-dependencies --chown=node:node /app/package.json ./package.json
COPY --chown=node:node contracts/canonical ./contracts/canonical
COPY --chown=node:node microservices/runtime ./microservices/runtime
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 CMD node -e "fetch('http://127.0.0.1:8080/health',{signal:AbortSignal.timeout(4000)}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "microservices/runtime/main.cjs"]
