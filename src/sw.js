importScripts("./scramjet-db.js", "./scram/scramjet.all.js");

const { ScramjetServiceWorker } = $scramjetLoadWorker();
const scramjet = new ScramjetServiceWorker();

const base = new URL("./", self.location.href).href;
const proxied = [base + "scramjet/", base + "scram/scramjet.wasm.wasm"];
let loading;

// Load the settings from the database once each time the worker starts
async function loadConfig() {
  scramjet.config = null;
  await scramjet.loadConfig();
  if (!scramjet.config) throw new Error("Proxy settings are not saved yet");
}

function configReady() {
  return loading ||= loadConfig().catch(error => {
    loading = null;
    throw error;
  });
}

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(clients.claim()));

// The page sent new settings: load them properly on the next request
self.addEventListener("message", e => {
  if (e.data?.scramjet$type === "loadConfig") loading = null;
});

self.addEventListener("fetch", e => {
  // Leave games, icons and the site itself alone
  if (!proxied.some(start => e.request.url.startsWith(start))) return;

  e.respondWith((async () => {
    try {
      await configReady();
    } catch (error) {
      console.error(error);
      // The hidden errorTrace box tells the page to retry by itself
      return new Response(
        '<textarea id="errorTrace" hidden></textarea><p>Proxy is still starting…</p>',
        { status: 503, headers: { "content-type": "text/html; charset=utf-8" } }
      );
    }
    return scramjet.route(e) ? scramjet.fetch(e) : fetch(e.request);
  })());
});
