# Ridge Rush race server. Build context = repository root (it shares web/js track code).
FROM node:20-alpine
WORKDIR /app
COPY server/package.json server/package-lock.json ./server/
RUN cd server && npm ci --omit=dev && npm cache clean --force
RUN apk add --no-cache su-exec
COPY server/server.js server/web3.js server/community.js server/sky.js ./server/
COPY web/js/core.js web/js/data.js web/js/terrain.js ./web/js/
ENV PORT=8080
EXPOSE 8080
# /data is a Docker volume (sign-ins, leaderboard, cloud saves): make it writable, then run as the unprivileged "node" user
CMD ["sh", "-c", "mkdir -p /data && chown -R node:node /data && exec su-exec node node server/server.js"]
