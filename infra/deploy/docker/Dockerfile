# Stage 1: Build static Astro output with Node 22 + pnpm
FROM node:26-alpine AS builder
WORKDIR /app

RUN corepack enable && corepack prepare pnpm@10 --activate

COPY package.json pnpm-lock.yaml* .npmrc* ./
RUN pnpm install --frozen-lockfile || pnpm install

COPY . .

ARG PUBLIC_SITE_URL=https://example.org
ENV PUBLIC_SITE_URL=${PUBLIC_SITE_URL}
RUN pnpm build

# Stage 2: Serve static files via non-root Caddy with gzip/zstd and /404.html
FROM caddy:2-alpine AS runtime
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=builder /app/dist /srv

RUN chown -R 1000:1000 /srv /config /data
USER 1000:1000

EXPOSE 8080
