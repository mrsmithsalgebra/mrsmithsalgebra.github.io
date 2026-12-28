# Cloudflare deployment notes

The Worker serves `site/` and forwards `/health`, `/sw.js`, `/scram/`, `/baremux/`, `/libcurl/`, and `/wisp/` to one Durable Object-managed Container. The Container runs the upstream Scramjet-App Node server on port 8080.

The `DESTINATION_ALLOWLIST` Worker variable is passed into the Container at startup. The custom Wisp server config turns those comma-separated hostnames into a hostname whitelist and limits destination ports to 80 and 443. The allowlist is empty by default; add hostnames you own or are authorized to proxy in `wrangler.jsonc` before deployment.

Use `npx wrangler@latest login` and `npx wrangler@latest deploy` from the repository root. Docker must be running for local Dockerfile builds. Alternatively, connect the repository to Workers Builds and use `npx wrangler deploy` as the production deploy command.
