FROM node:22-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/contracts/package.json packages/contracts/package.json
COPY apps/api/prisma apps/api/prisma
RUN npm ci --no-audit --no-fund
COPY apps/api apps/api
COPY packages/contracts packages/contracts
RUN npm run build:api

FROM node:22-bookworm-slim AS runtime
ARG APP_VERSION=local
LABEL org.opencontainers.image.version=${APP_VERSION}
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/apps/api ./apps/api
WORKDIR /app/apps/api
ENV NODE_ENV=production
USER node
EXPOSE 3030
CMD ["node", "dist/server.js"]
