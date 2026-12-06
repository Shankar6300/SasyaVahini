FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/package.json
COPY frontend/package.json ./frontend/package.json
RUN npm ci --workspace=frontend && \
    case $(uname -m) in \
      x86_64) npm install --no-save @rollup/rollup-linux-x64-musl ;; \
      aarch64) npm install --no-save @rollup/rollup-linux-arm64-musl ;; \
    esac
COPY frontend ./frontend
ARG VITE_API_BASE_URL=/api
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
RUN cp frontend/admin.html frontend/index.html && npm run build --workspace=frontend

FROM nginx:1.27-alpine
COPY admin/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/frontend/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --retries=3 CMD wget -qO- http://127.0.0.1/health || exit 1
