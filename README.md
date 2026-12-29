# VELORA V6 — Cloudflare-hosted Scramjet build
........................................................
VELORA is a personal browser-style interface. **The actual Scramjet runtime is hosted in a Cloudflare Container and routed through a Cloudflare Worker.** This is not a link launcher: the address bar calls the Scramjet controller, which creates a proxied browsing frame and uses the Wisp/libcurl transport.

## Architecture

- `cloudflare/site/` — VELORA static frontend served by the Worker.
- `cloudflare/worker.js` — same-origin router. It serves VELORA assets and forwards Scramjet, BareMux, libcurl, Wisp, service-worker, and health requests to the Container.
- `Dockerfile` — builds the official MercuryWorkshop Scramjet-App runtime.
- `cloudflare/scramjet/index.js` — Scramjet-App server entrypoint with a destination hostname allowlist and HTTP/HTTPS port restriction.
- `wrangler.jsonc` — Cloudflare Worker, static asset, Container, and Durable Object configuration.

The frontend and Scramjet endpoints are intentionally served from one HTTPS origin. This is required for the Scramjet service worker to control the browsing frame. The GitHub Pages copy can still be kept as a static preview, but the working proxy deployment is the Cloudflare Worker URL (or a custom domain attached to it).

## Before deploying

1. Create/sign in to a Cloudflare account and enable the **Workers Paid** plan. Cloudflare Containers are not available on Workers Free; the paid plan starts at $5/month and container usage/egress can add charges.
2. Install Docker Desktop (or another Docker-compatible engine) if deploying from your own computer.
3. Install Node.js 22 or newer.
4. Edit `wrangler.jsonc` and set `vars.DESTINATION_ALLOWLIST` to the exact hostnames you own or are authorized to proxy. It is empty by default, so no destinations are allowed until you configure it. Use comma-separated hostnames only — no protocol, path, or wildcard is needed. The runtime matches the hostname itself and its subdomains. Leave it empty to deny all destinations.
5. Do not turn this into an unrestricted public proxy. The Wisp transport enforces the allowlist and only permits destination ports 80 and 443. Add Cloudflare Access if this is intended to be private to you.

## Deploy from your computer

Open a terminal in the repository root (the folder containing `wrangler.jsonc`):

```bash
npx wrangler@latest login
npx wrangler@latest deploy
```

Wrangler builds the Scramjet Docker image, deploys the Container and Worker, and publishes the static VELORA frontend. The first deploy can take several minutes while Cloudflare provisions the image and container.

When deployment completes, open the `*.workers.dev` URL printed by Wrangler. The site must be opened on that Cloudflare URL, not the GitHub Pages URL, for the service worker and proxy endpoints to share the same origin.

## Deploy from GitHub

You can connect this repository in **Cloudflare → Workers & Pages → Create → Workers Builds**. Set the repository root as the build root and use `npx wrangler deploy` as the production deploy command. Keep the Dockerfile and `wrangler.jsonc` in the repository. Workers Builds can build Dockerfiles for Containers.

## Verify the runtime

1. Open `https://YOUR-WORKER.workers.dev/health`.
2. Expect JSON containing `"ok": true`, `"proxyRuntime": true`, `"engine": "scramjet"`, and your allowlist count.
3. In VELORA Settings, click **TEST CONNECTION**. It should show the same runtime status.
4. Enter a hostname that is on your allowlist in the top address bar. The page should open inside the Scramjet browsing frame. A hostname not on the allowlist should be blocked by Wisp.

## Important notes

- Scramjet is the only engine actually integrated in this build. Ultraviolet is visibly disabled rather than presented as a working engine; it needs a separate runtime integration.
- The current runtime is based on the upstream `MercuryWorkshop/Scramjet-App` repository and its dependency lockfile. The Docker build clones the upstream `main` branch, so a future upstream change can affect rebuilds.
- Cloudflare Containers require Workers Paid and have usage-based container/egress costs. Check current Cloudflare pricing before exposing the service.
- The allowlist is a meaningful restriction, not a substitute for authentication. Use Cloudflare Access, rate limits, and monitoring before exposing this to other people.
- Do not use this deployment to evade school, workplace, parental, geographic, or other access restrictions. Only proxy destinations you are authorized to access and serve.

## Local frontend preview

A plain static server can preview the VELORA interface, but proxying will not work from a separate local or GitHub Pages origin because the Scramjet service worker and transport endpoints must be served on the same origin as the page. Use the Cloudflare deployment for an end-to-end proxy test.
