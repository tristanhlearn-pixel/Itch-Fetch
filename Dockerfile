# Dockerfile — works on Fly.io, Render, Railway, and anywhere else that
# accepts containers. Slim Node base, no native compilers needed.

FROM node:20-slim

WORKDIR /app

# Install deps first so Docker can cache this layer.
COPY package.json ./
RUN npm install --omit=dev

# Then copy the rest.
COPY server ./server
COPY public ./public

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

CMD ["node", "server/index.js"]
