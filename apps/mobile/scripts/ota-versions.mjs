// Which older app versions also get each OTA update (.github/workflows/publish-app-update.yml).
// Updates only reach phones on the exact version they're published for, so a merge that ships as
// the new version misses everyone still on the App Store one. Each version in ota-versions.json is
// published too, but only while its build has the same native code as main: the hash covers the
// native dependencies and app.json (minus the version). When that changes, it's skipped with a
// warning, because new JS on an old build can crash it (what expo-age-range did to 1.3.0).
//
//   node scripts/ota-versions.mjs            the versions it's safe to publish for, one a line
//   node scripts/ota-versions.mjs --hash     this checkout's hash, for a new entry
//   node scripts/ota-versions.mjs --set X    writes X as app.json's version (CI only, never committed)
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const at = (f) => new URL(`../${f}`, import.meta.url);
const json = (f) => JSON.parse(readFileSync(at(f), "utf8"));
const app = json("app.json");
const [flag, arg] = process.argv.slice(2);

if (flag === "--set") {
  if (!/^\d+\.\d+\.\d+$/.test(arg ?? "")) throw new Error(`Not a version: ${arg}`);
  app.expo.version = arg;
  writeFileSync(at("app.json"), JSON.stringify(app, null, 2) + "\n");
} else {
  const { version, ...native } = app.expo;
  const deps = Object.entries(json("package.json").dependencies).filter(([name]) => !name.startsWith("@dibs/")).sort();
  const hash = createHash("sha256").update(JSON.stringify({ native, deps })).digest("hex").slice(0, 16);
  if (flag === "--hash") console.log(hash);
  else
    for (const [v, built] of Object.entries(json("ota-versions.json"))) {
      if (v === version) continue;
      if (built === hash) console.log(v);
      else console.error(`::warning::Not publishing to ${v}: main's native code has changed since that build. Take it out of ota-versions.json.`);
    }
}
