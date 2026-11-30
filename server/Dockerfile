# Ridge Rush race server. Build context = repository root (it shares web/js track code).
FROM node:20-alpine
WORKDIR /app
COPY server/package.json server/package-lock.json ./server/
RUN cd server && npm ci --omit=dev && npm cache clean --force
COPY server/server.js server/web3.js ./server/
COPY web/js/core.js web/js/data.js web/js/terrain.js ./web/js/
USER node
ENV PORT=8080
EXPOSE 8080
CMD ["node", "server/server.js"]
