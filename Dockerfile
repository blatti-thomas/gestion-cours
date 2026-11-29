# ─────────────────────────────────────────────
# Stage 1 — Build du frontend React
# ─────────────────────────────────────────────
FROM node:20-alpine AS frontend-builder

WORKDIR /app/frontend

COPY frontend/package*.json ./
RUN npm install

COPY frontend/ ./
RUN npm run build

# ─────────────────────────────────────────────
# Stage 2 — Image de production finale
# ─────────────────────────────────────────────
FROM node:20-alpine AS production

# Dépendances système pour better-sqlite3
RUN apk add --no-cache python3 make g++

WORKDIR /app

# Install backend deps
COPY backend/package*.json ./backend/
RUN cd backend && npm install --omit=dev

# Copy backend sources
COPY backend/ ./backend/

# Copy built frontend from Stage 1
COPY --from=frontend-builder /app/frontend/dist ./frontend/dist

# Volume pour la persistance des données
VOLUME ["/data"]

ENV NODE_ENV=production
ENV PORT=3000
ENV DATA_DIR=/data

EXPOSE 3000

CMD ["node", "backend/server.js"]
