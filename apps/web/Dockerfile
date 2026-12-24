# Se construit depuis apps/, pour avoir le thème partagé.
FROM node:24.24.0-alpine AS construction
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /apps/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY theme ../theme
COPY web ./
RUN npm run build

FROM node:24.24.0-alpine
WORKDIR /apps
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=construction --chown=node /apps/web/.next/standalone ./
COPY --from=construction /apps/web/.next/static ./web/.next/static
COPY --from=construction /apps/web/public ./web/public
USER node
EXPOSE 3000
HEALTHCHECK --interval=5s --timeout=4s --retries=10 CMD wget -q -O /dev/null http://127.0.0.1:3000/icon.svg
CMD ["node", "web/server.js"]
