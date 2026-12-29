import { cpSync, rmSync, existsSync, readdirSync, writeFileSync } from "node:fs";
rmSync("site", { recursive: true, force: true });
cpSync("src", "site", { recursive: true });
for (const [pkg, dir] of [["scramjet", "scram"], ["bare-mux", "baremux"], ["libcurl-transport", "libcurl"]])
  cpSync(`node_modules/@mercuryworkshop/${pkg}/dist`, `site/${dir}`, { recursive: true });

// Games library
cpSync("games", "site/games", { recursive: true });
if (existsSync("icons")) cpSync("icons", "site/icons", { recursive: true });

// Make the game list from the games folder, unless you already have your own
if (!existsSync("games/velora-catalog.json")) {
  const tile = letter => "data:image/svg+xml," + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 138 100"><rect width="138" height="100" fill="#2a0a10"/><text x="69" y="67" text-anchor="middle" font-family="sans-serif" font-size="48" fill="#ff1430">${letter}</text></svg>`);
  const games = readdirSync("games")
    .filter(file => file.endsWith(".html"))
    .map(file => {
      const name = file.replace(/^\d+ - /, "").replace(/\.html$/, "").replace(/_ /g, ": ");
      return { name, file, icon: tile(name[0].toUpperCase()) };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  writeFileSync("site/games/velora-catalog.json", JSON.stringify(games));
}
