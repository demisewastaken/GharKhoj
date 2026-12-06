FROM node:24-alpine AS builder

WORKDIR /app

COPY package.json ./
COPY apps/api/package.json ./apps/api/package.json

RUN npm install --workspace=@gharkhoj/api --include-workspace-root=false

COPY apps/api/tsconfig.json ./apps/api/tsconfig.json
COPY apps/api/src ./apps/api/src

RUN npm --workspace=@gharkhoj/api run build

FROM node:24-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production

COPY package.json ./
COPY apps/api/package.json ./apps/api/package.json
RUN npm install --workspace=@gharkhoj/api --omit=dev --include-workspace-root=false

COPY --from=builder /app/apps/api/dist ./apps/api/dist

EXPOSE 3001
CMD ["node", "apps/api/dist/server.js"]
