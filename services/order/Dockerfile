FROM node:24.24.0-alpine AS construction
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:24.24.0-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=construction /app/package.json ./
COPY --from=construction /app/node_modules ./node_modules
COPY --from=construction /app/dist/src ./dist/src
COPY migrations ./migrations
USER node
EXPOSE 3000
HEALTHCHECK --interval=5s --timeout=4s --retries=10 CMD wget -q -O /dev/null http://127.0.0.1:3000/health/ready
CMD ["node", "dist/src/main.js"]
