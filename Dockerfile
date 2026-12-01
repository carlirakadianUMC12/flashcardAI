# Build frontend React, lalu jalankan server Express yang menyajikan hasilnya.
# MongoDB tidak termasuk: isi MONGODB_URI (mis. Atlas) saat menjalankan container.

FROM node:22-alpine AS client-build
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

FROM node:22-alpine AS server-deps
WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci --omit=dev

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=server-deps /app/server/node_modules ./server/node_modules
COPY server/package.json ./server/package.json
COPY server/src ./server/src
COPY --from=client-build /app/client/dist ./client/dist

EXPOSE 4000
CMD ["node", "--max-old-space-size=192", "server/src/index.js"]
