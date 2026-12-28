# Multi-Platform Deployment Templates (`infra/deploy`)

Every deployment template enforces two safety invariants:
1. Production deploys depend on passing CI checks (`needs: [ci]`).
2. Placeholder origins (`example.org` / `example.com`) are rejected before publishing.

| Platform | Template | Required Secrets |
| --- | --- | --- |
| **GitHub Pages (Default in Starter)** | `templates/starter/.github/workflows/deploy-pages.yml` | None (OIDC `id-token: write`) |
| **Cloudflare Pages** | `cloudflare-pages/wrangler.jsonc` | Git connection or `CLOUDFLARE_API_TOKEN` |
| **Vercel** | `vercel/vercel.json` | Git connection (zero config) |
| **Docker (Self-Hosted)** | `docker/Dockerfile` + `docker/Caddyfile` | None |
| **FTP + DogeCloud CDN** | `ftp-dogecloud/deploy.yml` | `FTP_*` (6) + optional `DOGECLOUD_*` (2) |

## Usage

Copy the files from your chosen platform folder into the root of your Horizon site repository (or let `pnpm create horizon --deploy <pages|cloudflare|vercel|docker>` scaffold them automatically).

### Docker Self-Hosting

```bash
docker build --build-arg PUBLIC_SITE_URL=https://blog.example.com -t horizon-blog .
docker run -p 8080:8080 horizon-blog
```
