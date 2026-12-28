# Self-Hosted Artalk Backend Kit (`infra/artalk`)

Production-ready Docker Compose stack pinned to **Artalk 2.11** (matching `@horizon/comments-artalk`) with PostgreSQL 16 by default and an optional lightweight SQLite profile.

## Quick Start (PostgreSQL — Recommended)

```bash
cp .env.example .env
cp artalk.example.yml artalk.yml
# Edit `.env` and `artalk.yml` with strong secrets and your site domain
docker compose up -d
```

## Lightweight Single-Container Mode (SQLite)

```bash
cp .env.example .env
docker compose --profile sqlite up -d artalk-sqlite
```

## Connecting Horizon

Install `@horizon/comments-artalk` in your blog and update `horizon.config.ts`:

```ts
import { artalkPlugin } from "@horizon/comments-artalk";
import { defineHorizonConfig } from "@horizon/theme/config";

export default defineHorizonConfig({
  // ...
  commentPlugins: [artalkPlugin()],
  comments: process.env.PUBLIC_ARTALK_SERVER
    ? {
        provider: "artalk",
        server: process.env.PUBLIC_ARTALK_SERVER,
        site: "Horizon Blog",
        imgUpload: false,
      }
    : { provider: "none" },
});
```

## `pageKey` Compatibility Checklist

Horizon configures `trailingSlash: "always"` and passes `location.pathname` as the Artalk `pageKey` (e.g. `/posts/welcome-to-horizon/`). When migrating existing Artalk data:

- Ensure every historical `pageKey` includes a leading and trailing `/`;
- Keep `trusted_domains` aligned with your canonical `PUBLIC_SITE_URL`.

## Backup & Restore

```bash
# PostgreSQL logical dump
docker compose exec postgres pg_dump -U artalk artalk > artalk-backup.sql

# Artalk portable JSON export / import
docker compose exec artalk artalk export > artalk-export.artrans
docker compose exec -T artalk artalk import < artalk-export.artrans
```
