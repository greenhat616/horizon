# Horizon Starter

A fast, zero-framework static blog powered by [Astro 7](https://astro.build) and [`@horizon/theme`](https://github.com/greenhat616/horizon).

## Quick Start

```bash
pnpm install
pnpm dev      # http://localhost:4321
pnpm build    # Build static site into dist/
pnpm preview  # Preview dist/ locally
```

## Authoring Commands

```bash
pnpm post:new         # Scaffold a draft post in src/content/posts/
pnpm post:publish     # Publish a draft post and stamp its date
pnpm check:friends    # Health-check links in src/content/friends.yaml
```

## Configuration

Edit `horizon.config.ts` to customize site metadata, navigation, theme accent colors (`theme.accent`), language (`zh-CN` / `en`), timezone, license, friends, Component Shadowing (`components`), and optional comment plugins (e.g. `@horizon/comments-artalk`).

## Deployment

GitHub Pages OIDC deployment is pre-configured in `.github/workflows/deploy-pages.yml` (zero secrets required). Enable **Settings → Pages → Source: GitHub Actions** and set the `PUBLIC_SITE_URL` repository variable to your canonical domain.
