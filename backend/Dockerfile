FROM node:22-alpine
WORKDIR /app/backend
ENV NODE_ENV=production MIGRATIONS_DIR=/app/database/migrations
COPY backend/package*.json ./
RUN npm ci --omit=dev
COPY backend/src ./src
COPY database /app/database
USER node
EXPOSE 3000
CMD ["node", "src/server.js"]
