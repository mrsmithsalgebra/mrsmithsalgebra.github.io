import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { server as wisp, logging } from "@mercuryworkshop/wisp-js/server";
import Fastify from "fastify";
import fastifyStatic from "@fastify/static";
import { scramjetPath } from "@mercuryworkshop/scramjet/path";
import { libcurlPath } from "@mercuryworkshop/libcurl-transport";
import { baremuxPath } from "@mercuryworkshop/bare-mux/node";

const publicPath = fileURLToPath(new URL("../public/", import.meta.url));
const allowlist = (process.env.DESTINATION_ALLOWLIST || "")
  .split(",")
  .map((host) => host.trim().toLowerCase().replace(/^\*\./, ""))
  .filter((host) => /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(host));
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

logging.set_level(logging.NONE);
Object.assign(wisp.options, {
  allow_udp_streams: false,
  hostname_whitelist: allowlist.map((host) => new RegExp(`(^|\\.)${escapeRegex(host)}$`, "i")),
  port_whitelist: [80, 443],
  dns_servers: ["1.1.1.1", "1.0.0.1"],
});

const server = createServer();
const fastify = Fastify({
  serverFactory: (handler) => server
    .on("request", (req, res) => {
      res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
      res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
      res.setHeader("X-Content-Type-Options", "nosniff");
      handler(req, res);
    })
    .on("upgrade", (req, socket, head) => {
      if (req.url.endsWith("/wisp/")) wisp.routeRequest(req, socket, head);
      else socket.end();
    }),
});

fastify.get("/health", async () => ({
  ok: true,
  service: "VELORA Scramjet runtime",
  proxyRuntime: true,
  engine: "scramjet",
  transport: "Wisp + libcurl",
  allowedHostCount: allowlist.length,
  allowlistConfigured: allowlist.length > 0,
}));
fastify.register(fastifyStatic, { root: publicPath, decorateReply: true });
fastify.register(fastifyStatic, { root: scramjetPath, prefix: "/scram/", decorateReply: false });
fastify.register(fastifyStatic, { root: libcurlPath, prefix: "/libcurl/", decorateReply: false });
fastify.register(fastifyStatic, { root: baremuxPath, prefix: "/baremux/", decorateReply: false });
fastify.setNotFoundHandler((request, reply) => reply.code(404).type("text/plain").send("Not found"));

server.on("listening", () => {
  const address = server.address();
  console.log(`VELORA Scramjet container listening on 0.0.0.0:${address.port}`);
  console.log(`Destination allowlist entries: ${allowlist.length}`);
});
process.on("SIGINT", () => fastify.close().finally(() => process.exit(0)));
process.on("SIGTERM", () => fastify.close().finally(() => process.exit(0)));
const port = Number(process.env.PORT || 8080);
await fastify.listen({ port, host: "0.0.0.0" });
