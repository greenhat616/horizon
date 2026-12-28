# Horizon

Zero-framework static blog theme, modular Astro 7 toolkit, starter template, self-hosting kits, and scaffolding CLI.

- **Single Core, Dual Distribution**: `@horizon/theme` + 5 modular capability packages power both `templates/starter` (synced to `horizon-starter` GitHub Template) and `create-horizon` CLI, enabling downstream sites to upgrade cleanly via `pnpm up`.
- **Zero-Secret Starter**: Pure static by default, zero external font/icon/CDN requirements, optional pluggable comments (`provider: "none"` by default), and OIDC GitHub Pages deployment out of the box.
- **Real-World Dogfooding**: The repository root runs the live production blog (`i.a632079.me`) directly on `@horizon/theme`, preserving its 80-route URL parity baseline, RSS feed, 33 friend links, and SRI checks.

---

## Quick Start (New Site)

```bash
pnpm create horizon my-blog
cd my-blog
pnpm install
pnpm dev
```

Non-interactive example:

```bash
pnpm create horizon my-blog --yes --lang zh-CN --comments artalk --with-artalk-infra --deploy docker
```

---

## Monorepo Architecture

```text
horizon/
├── packages/
│   ├── ui/                 # @horizon/ui — Tailwind v4 color-mix() tokens, 9 inline SVG icons, Astro primitives
│   ├── astro-css-dts/      # @horizon/astro-css-dts — LightningCSS CSS Module .d.ts generator + CLI
│   ├── astro-markdown/     # @horizon/astro-markdown — Astro 7 unified / Code Card / Shell / optional ./hugo-compat
│   ├── astro-site-guard/   # @horizon/astro-site-guard — URL parity manifest + CDN/SRI HTML guard + sri CLI
│   ├── comments-artalk/    # @horizon/comments-artalk — Optional lazy-loaded Artalk comment plugin
│   ├── theme/              # @horizon/theme — horizonTheme() Integration, layouts, components, routes, `horizon` CLI
│   └── create-horizon/     # create-horizon — Interactive & non-interactive scaffolding CLI
├── templates/
│   └── starter/            # Thin zero-secret starter template (CI target + GitHub Template sync source)
├── infra/
│   ├── artalk/             # Self-hosted Artalk 2.11 + PostgreSQL 16 (and SQLite profile) Compose + Caddy/Nginx
│   └── deploy/             # Multi-platform deploy configs (Cloudflare Pages, Vercel, Docker, FTP+DogeCloud)
├── horizon.config.ts       # Main site dogfooding config
├── astro.config.ts         # Thin Astro entry invoking horizonTheme(horizonConfig)
└── src/content/            # Main site content (posts, pages, friends.yaml)
```

---

## Development & Quality Gates

Requires **Node >= 22.12.0** and **pnpm >= 10.0.0**.

```bash
pnpm install             # Install workspace dependencies & husky hooks
pnpm build:packages      # Compile all workspace packages with tsdown
pnpm dev                 # Start local Astro dev server
pnpm build               # Build all packages + main static site
pnpm css:types:check     # Verify CSS Module .d.ts declarations
pnpm fmt:check           # Prettier formatting check
pnpm lint                # ESLint flat config check
pnpm typecheck           # css:types:check + astro check + tsc --noEmit
```

### Authoring CLI (`@horizon/theme`)

```bash
pnpm post:new            # horizon post new
pnpm post:publish        # horizon post publish
pnpm check:friends       # horizon friends check
pnpm freeze-urls         # astro-site-guard update-manifest
```

---

## Release & Starter Sync

- **Changesets**: `.changeset/config.json` + `.github/workflows/release.yml` publish packages to npm with OIDC provenance.
- **Template Sync**: `.github/workflows/sync-starter.yml` stages `templates/starter/` with `workspace:*` rewritten to published semver ranges and syncs it to `greenhat616/horizon-starter`.

---

## License

[MIT](./LICENSE)
