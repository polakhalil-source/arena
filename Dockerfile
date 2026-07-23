# Arena — single-service image: Express + Socket.IO serving the built client.
FROM node:20-slim

WORKDIR /app

# Install with the workspace manifests only, so this layer caches well.
COPY package.json package-lock.json ./
COPY client/package.json client/
COPY server/package.json server/
RUN npm ci --include=dev

# Build the client, then drop dev dependencies from the runtime image.
COPY . .
RUN npm run build && npm prune --omit=dev

ENV NODE_ENV=production
EXPOSE 8000

CMD ["npm", "start"]
