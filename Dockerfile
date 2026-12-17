# Eventli — one image serving the Express API and the built React client.

# ---- 1. Build the React client ----
FROM node:22-bookworm-slim AS client
WORKDIR /client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
# VITE_* values are baked into the bundle at build time.
ARG VITE_SENTRY_DSN=""
ENV VITE_SENTRY_DSN=$VITE_SENTRY_DSN
RUN npm run build

# ---- 2. Backend production dependencies ----
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev

# ---- 3. Runtime ----
FROM node:22-bookworm-slim
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package*.json app.js healthcheck.js ./
COPY db ./db
COPY routes ./routes
COPY utils ./utils
COPY public ./public
COPY views ./views
COPY --from=client /client/dist ./client/dist
USER node
EXPOSE 3000
CMD ["node", "app.js"]
