FROM node:22-bookworm-slim
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev
COPY server/src ./src
COPY server/sites ./sites
COPY server/photos ./photos
COPY server/tsconfig.json ./
USER node
EXPOSE 4000
CMD ["node", "--import", "tsx", "src/index.ts"]
