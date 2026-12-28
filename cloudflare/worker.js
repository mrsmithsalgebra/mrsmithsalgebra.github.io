import { DurableObject } from "cloudflare:workers";

const PORT = 8080;
const INACTIVITY_TIMEOUT_MS = 10 * 60 * 1000;
const CONTAINER_NAME = "velora-scramjet";
const CONTAINER_PATHS = ["/health", "/sw.js", "/wisp/", "/scram/", "/baremux/", "/libcurl/"];

export class ScramjetContainer extends DurableObject {
  starting;

  constructor(ctx, env) {
    super(ctx, env);
    if (ctx.container.running) {
      void ctx.blockConcurrencyWhile(() => ctx.container.setInactivityTimeout(INACTIVITY_TIMEOUT_MS));
    }
  }

  async ensureReady() {
    const container = this.ctx.container;
    if (!container.running) {
      container.start({
        image: container.images.base,
        instance: "basic",
        enableInternet: true,
        env: { DESTINATION_ALLOWLIST: this.env.DESTINATION_ALLOWLIST || "" },
      });
    }
    await container.setInactivityTimeout(INACTIVITY_TIMEOUT_MS);
    const port = container.getTcpPort(PORT);
    let lastError;
    for (let attempt = 0; attempt < 60; attempt++) {
      try {
        const response = await port.fetch("http://container/health", { signal: AbortSignal.timeout(1500) });
        if (response.ok) return;
        lastError = new Error(`Container health returned HTTP ${response.status}`);
      } catch (error) { lastError = error; }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    throw new Error("Scramjet container did not become ready on port 8080", { cause: lastError });
  }

  async fetch(request) {
    this.starting ??= this.ensureReady().finally(() => { this.starting = undefined; });
    await this.starting;
    const url = new URL(request.url);
    url.protocol = "http:";
    url.host = "container";
    const forwarded = new Request(url, request);
    forwarded.headers.delete("host");
    return this.ctx.container.getTcpPort(PORT).fetch(forwarded);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (CONTAINER_PATHS.some((path) => url.pathname === path || url.pathname.startsWith(path))) {
      return env.SCRAMJET_CONTAINER.getByName(CONTAINER_NAME).fetch(request);
    }
    const response = await env.ASSETS.fetch(request);
    const headers = new Headers(response.headers);
    headers.set("Cross-Origin-Opener-Policy", "same-origin");
    headers.set("Cross-Origin-Embedder-Policy", "require-corp");
    headers.set("X-Content-Type-Options", "nosniff");
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  },
};
