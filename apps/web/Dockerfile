FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/contracts/package.json packages/contracts/package.json
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY apps/web apps/web
COPY packages/contracts packages/contracts
RUN npm run build --workspace @config-manager/web

FROM nginx:1.28-alpine
ARG APP_VERSION=local
LABEL org.opencontainers.image.version=${APP_VERSION}
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
RUN printf '%s\n' "${APP_VERSION}" > /usr/share/nginx/html/version.txt
EXPOSE 80
