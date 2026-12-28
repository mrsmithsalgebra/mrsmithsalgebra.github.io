import { cpSync, rmSync } from "node:fs";
rmSync("site", { recursive: true, force: true });
cpSync("src", "site", { recursive: true });
for (const [pkg, dir] of [["scramjet", "scram"], ["bare-mux", "baremux"], ["libcurl-transport", "libcurl"]])
  cpSync(`node_modules/@mercuryworkshop/${pkg}/dist`, `site/${dir}`, { recursive: true });
