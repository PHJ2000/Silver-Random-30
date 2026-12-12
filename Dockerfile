FROM node:24-alpine AS build
WORKDIR /srv
COPY package.json ./
COPY app/package*.json app/
COPY server/package*.json server/
RUN npm run setup
COPY app app
COPY server server
COPY shared shared
RUN npm run build && npm prune --prefix server --omit=dev --ignore-scripts

FROM node:24-alpine
WORKDIR /srv
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080 TZ=Asia/Seoul
COPY --from=build /srv/server/dist server/dist
COPY --from=build /srv/server/node_modules server/node_modules
COPY --from=build /srv/server/package.json server/
COPY --from=build /srv/app/dist app/dist
RUN mkdir /srv/data && chown node:node /srv/data && chmod 700 /srv/data
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=4s --start-period=5s CMD ["node","server/dist/health.js"]
CMD ["node","server/dist/index.js"]
