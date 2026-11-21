# Standalone Linux image for KGX Offline workerd Security Lab (independent of Windows host node_modules)
FROM node:22-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json tsconfig.json ./
RUN npm ci --no-audit --no-fund

COPY packages ./packages
COPY docs/contracts ./docs/contracts
COPY docker/security-lab ./docker/security-lab
COPY scripts ./scripts
RUN chmod +x docker/security-lab/entrypoint.sh

ENV NODE_ENV=test
ENV WRANGLER_SEND_METRICS=false

EXPOSE 8787
CMD ["sh", "docker/security-lab/entrypoint.sh"]
