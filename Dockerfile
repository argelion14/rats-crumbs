FROM node:24-trixie-slim AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
# better-sqlite3 y sharp ya traen su binario; sin esto, npm intentaría compilar SQLite.
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build && npm prune --omit=dev --ignore-scripts

FROM ubuntu:26.04
RUN apt-get update \
	&& apt-get install -y --no-install-recommends ffmpeg libheif-examples libheif-plugin-libde265 \
	&& rm -rf /var/lib/apt/lists/* \
	&& useradd --system --user-group diario
WORKDIR /app
COPY --from=build /usr/local/bin/node /usr/local/bin/node
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/build ./build
COPY scripts ./scripts
ENV NODE_ENV=production DATA_DIR=/datos PORT=8420 BODY_SIZE_LIMIT=16M
EXPOSE 8420
HEALTHCHECK --interval=1m --start-period=20s CMD ["node", "-e", "fetch('http://127.0.0.1:8420/entrar').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
ENTRYPOINT ["sh", "scripts/arrancar.sh"]
