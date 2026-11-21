# Multi-stage Linux image for KGX Offline workerd Security Lab (non-root `node` uid=1000, zero extraneous esbuild in runtime)
FROM node:24-bookworm-slim AS builder
WORKDIR /build
COPY package.json package-lock.json tsconfig.json ./
RUN npm ci --no-audit --no-fund && npm install --no-save esbuild
COPY packages ./packages
RUN npx --no-install esbuild packages/web/src/worker.ts \
  --bundle --format=esm --platform=browser --target=es2022 \
  --conditions=workerd,worker,browser,import --main-fields=browser,module,main \
  --external:node:* --external:cloudflare:* --outfile=/build/dist/worker.js

FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json tsconfig.json ./
RUN npm ci --no-audit --no-fund
COPY --from=builder /build/dist/worker.js /app/dist/worker.js
COPY packages ./packages
COPY docs/contracts ./docs/contracts
COPY docker/security-lab ./docker/security-lab
COPY scripts ./scripts
RUN chown -R node:node /app

ENV NODE_ENV=test
USER node

EXPOSE 8787
CMD ["node", "docker/security-lab/start-workerd.mjs"]
