import { cpSync, rmSync, existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import sharp from "sharp";

// Get any missing icons first. The downloader deletes itself once it is done.
if (existsSync("get_icons.mjs")) await import("./get_icons.mjs");
rmSync("site", { recursive: true, force: true });
cpSync("src", "site", { recursive: true });
// The front page is the algebra page (root index.html); the app moves to app.html
cpSync("src/index.html", "site/app.html");
cpSync("index.html", "site/index.html");
for (const [pkg, dir] of [["scramjet", "scram"], ["bare-mux", "baremux"], ["libcurl-transport", "libcurl"]])
  cpSync(`node_modules/@mercuryworkshop/${pkg}/dist`, `site/${dir}`, { recursive: true });

// Games library
cpSync("games", "site/games", { recursive: true });

// The downloaded games carry a hidden ad script that injects itself into the main page
// (it loads code from bellnewyork.org). Remove it from the published copies.
let cleaned = 0;
for (const file of readdirSync("site/games")) {
  if (!file.endsWith(".html")) continue;
  const path = `site/games/${file}`;
  const html = readFileSync(path, "utf8");
  const safe = html.replace(/<script data-r="[0-9a-f]{6}">[\s\S]*?<\/script>/g, "");
  if (safe !== html) {
    writeFileSync(path, safe);
    cleaned++;
  }
}
console.log(`Removed the hidden ad script from ${cleaned} games`);
// Publish small copies of your icons (some originals are over 10 MB). Originals stay as they are.
const small = new Map();
if (existsSync("icons")) {
  mkdirSync("site/icons", { recursive: true });
  for (const f of readdirSync("icons")) {
    try {
      await sharp(`icons/${f}`)
        .resize({ width: 320, height: 320, fit: "outside", withoutEnlargement: true })
        .webp({ quality: 75 })
        .toFile(`site/icons/${f}.webp`);
      small.set(f, `${f}.webp`);
    } catch {
      cpSync(`icons/${f}`, `site/icons/${f}`, { recursive: true });
      small.set(f, f);
    }
  }
}

// Make the game list from the games folder, unless you already have your own
if (!existsSync("games/velora-catalog.json")) {
  const tile = letter => "data:image/svg+xml," + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 138 100"><rect width="138" height="100" fill="#2a0a10"/><text x="69" y="67" text-anchor="middle" font-family="sans-serif" font-size="48" fill="#ff1430">${letter}</text></svg>`);
  // Your pictures: icons/114.png, icons/2048.png or icons/114 - 2048.png all work
  const clean = text => text.toLowerCase().replace(/[^a-z0-9]/g, "");
  const mine = new Map();
  if (existsSync("icons")) for (const f of readdirSync("icons")) {
    const match = f.match(/^(.+)\.(png|jpe?g|webp|gif|svg)$/i);
    if (match) mine.set(clean(match[1]), f);
  }
  let used = 0;
  const games = readdirSync("games")
    .filter(file => file.endsWith(".html"))
    .map(file => {
      const name = file.replace(/^\d+ - /, "").replace(/\.html$/, "").replace(/_ /g, ": ");
      const id = file.split(" - ")[0];
      const own = mine.get(clean(file.replace(/\.html$/, ""))) ?? mine.get(id) ?? mine.get(clean(name));
      if (own) used++;
      // Pictures come only from your own site; a game with none gets a letter
      const icon = own ? `icons/${encodeURIComponent(small.get(own))}`
        : tile(name[0].toUpperCase());
      return { name, file, icon };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  writeFileSync("site/games/velora-catalog.json", JSON.stringify(games));
  console.log(`${used} of ${games.length} games use pictures from your icons folder`);
}
