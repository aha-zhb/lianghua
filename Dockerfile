FROM node:24-bookworm-slim AS build
WORKDIR /app
RUN sed -i 's|deb.debian.org/debian|mirrors.aliyun.com/debian|g; s|deb.debian.org/debian-security|mirrors.aliyun.com/debian-security|g' /etc/apt/sources.list.d/debian.sources && apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npm ci
COPY . .
RUN npm run db:generate && npm run build

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
RUN sed -i 's|deb.debian.org/debian|mirrors.aliyun.com/debian|g; s|deb.debian.org/debian-security|mirrors.aliyun.com/debian-security|g' /etc/apt/sources.list.d/debian.sources && apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY --from=build /app ./
EXPOSE 3010
CMD ["sh", "-c", "npm run db:migrate && ./node_modules/.bin/next start --hostname 0.0.0.0 -p 3010"]
