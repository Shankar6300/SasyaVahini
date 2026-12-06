FROM node:20-alpine
RUN apk add --no-cache openssl
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/package.json
COPY frontend/package.json ./frontend/package.json
RUN npm ci --workspace=backend
COPY backend ./backend
RUN npx prisma generate --schema=backend/prisma/schema.prisma
RUN chown -R node:node /app
USER node
ENV NODE_ENV=production PORT=5000
EXPOSE 5000
CMD ["sh", "-c", "npx prisma db push --schema=backend/prisma/schema.prisma --accept-data-loss && (node backend/prisma/seed.js || true) && (node backend/prisma/ensureAdmin.js || true) && npm run start --workspace=backend"]
