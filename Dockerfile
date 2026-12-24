# Arena: one service, Express and Socket.IO serving the built client.

FROM node:24-slim AS build
WORKDIR /app
# The manifests on their own first, so that this layer is only rebuilt when a dependency changes.
COPY package.json package-lock.json ./
COPY client/package.json client/
COPY server/package.json server/
RUN npm ci
COPY client client
RUN npm run build

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
COPY client/package.json client/
COPY server/package.json server/
RUN npm ci --omit=dev --workspace server && npm cache clean --force
# Copied by name, never as a whole folder: whatever else lies around on the machine that builds this stays there.
COPY server/src server/src
COPY --from=build /app/client/dist client/dist

USER node
EXPOSE 8000
# Node itself, not npm around it: npm does not pass on the stop signal of a redeploy, and the server
# needs that signal to save the running games.
CMD ["node", "server/src/index.js"]
