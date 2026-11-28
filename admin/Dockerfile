# The admin service. Node 24 runs the TypeScript files directly (type stripping),
# so there is no build step.
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY src ./src

# The admin data is saved in /data, a Docker volume, owned by the unprivileged "node" user.
RUN mkdir -p /data && chown node:node /data
USER node
ENV PORT=8001 DATA_FILE=/data/admin.json
EXPOSE 8001
CMD ["node", "src/main.ts"]
