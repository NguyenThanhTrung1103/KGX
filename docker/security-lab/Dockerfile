# Standalone Linux image for KGX Offline workerd Security Lab (independent of Windows host node_modules)
FROM node:24-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json tsconfig.json ./
RUN npm ci --no-audit --no-fund && npm install --no-save esbuild

COPY packages ./packages
COPY docs/contracts ./docs/contracts
COPY docker/security-lab ./docker/security-lab
COPY scripts ./scripts

ENV NODE_ENV=test

EXPOSE 8787
CMD ["node", "docker/security-lab/start-workerd.mjs"]
