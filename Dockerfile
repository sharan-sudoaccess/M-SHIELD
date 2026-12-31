FROM node:26-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json ./
COPY backend backend
COPY frontend frontend
RUN npm run build && npm prune --omit=dev

FROM node:26-bookworm-slim
WORKDIR /app
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/dist dist
COPY package.json ./
COPY backend backend
COPY database database
USER node
CMD ["node","backend/server.ts"]
