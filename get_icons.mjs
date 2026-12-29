// Downloads any missing game pictures from gn-math into the icons folder, then deletes itself.
import { mkdirSync, readdirSync, writeFileSync, unlinkSync } from "node:fs";
import { fileURLToPath } from "node:url";

mkdirSync("icons", { recursive: true });
const clean = text => text.toLowerCase().replace(/[^a-z0-9]/g, "");
const have = new Set(readdirSync("icons").map(f => clean(f.replace(/\.[^.]+$/, ""))));

const wanted = readdirSync("games").filter(f => f.endsWith(".html")).flatMap(file => {
  const stem = file.slice(0, -5);
  const id = stem.split(" - ")[0];
  const name = stem.replace(/^\d+ - /, "").replace(/_ /g, ": ");
  const found = [clean(stem), id, clean(name)].some(key => have.has(key));
  return /^\d+$/.test(id) && !found ? [id] : [];
});

// true = saved, null = gn-math has no picture, false = try again later
async function download(id) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(`https://raw.githubusercontent.com/gn-math/covers/main/${id}.png`,
        { signal: AbortSignal.timeout(20000) });
      if (response.status === 404) return null;
      if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) throw new Error();
      writeFileSync(`icons/${id}.png`, Buffer.from(await response.arrayBuffer()));
      return true;
    } catch {
      await new Promise(done => setTimeout(done, attempt * 1000));
    }
  }
  return false;
}

console.log(`Downloading ${wanted.length} missing icons...`);
const results = [];
for (let i = 0; i < wanted.length; i += 8) {
  results.push(...await Promise.all(wanted.slice(i, i + 8).map(download)));
}
console.log(`Downloaded ${results.filter(Boolean).length} of ${wanted.length}`);

if (results.includes(false)) {
  console.log("Some failed. Run npm run build again to retry.");
} else {
  unlinkSync(fileURLToPath(import.meta.url));
  console.log("Icons done. get_icons.mjs deleted itself.");
}
