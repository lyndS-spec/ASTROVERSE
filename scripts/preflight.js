// Run before you submit or deploy:  npm run check
// Looks for the mistakes that are easy to make and hard to notice.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { buildSeed, SEED_DIR } from "../db.js";

const root = fileURLToPath(new URL("..", import.meta.url));
let failed = 0;
const ok = (msg) => console.log(`  ok    ${msg}`);
const warn = (msg) => console.log(`  WARN  ${msg}`);
const fail = (msg) => { failed++; console.log(`  FAIL  ${msg}`); };
const read = (path) => readFileSync(join(root, path), "utf8");
const readJson = (file) => JSON.parse(readFileSync(join(SEED_DIR, file), "utf8"));

console.log("ASTROVERSE pre-flight check\n");

// 1. Node version
const [major, minor] = process.versions.node.split(".").map(Number);
major > 22 || (major === 22 && minor >= 13) ? ok(`Node ${process.versions.node}`) : fail(`Node ${process.versions.node} is too old. Install 22.13 or newer.`);

// 2. Does the database hold edits that the seed files do not? (They would be lost on a reset or a deploy.)
const live = buildSeed();
const norm = (value) => JSON.parse(JSON.stringify(value));
const fromFiles = {
  "bodies.json": readJson("bodies.json").map((b) => ({
    id: b.id, name: b.name, summary: b.summary, color: b.color, orbit: b.orbit ?? 0, size: b.size ?? 1, period: b.period ?? 0,
    facts: Object.fromEntries(Object.entries(b.facts || {}).map(([k, v]) => [k, String(v)])), layers: b.layers || [], tabs: b.tabs || {},
  })),
  "about.json": Object.fromEntries(Object.entries(readJson("about.json")).map(([id, a]) => [id, { nasa: a.nasa ?? null, eyes: a.eyes ?? null, sections: a.sections || [] }])),
  "body-trivia.json": readJson("body-trivia.json"),
  "trivia.json": readJson("trivia.json"),
};
// List each place where the two sides differ, so you can tell which one is out of date.
const label = (list, i) => { const x = list?.[i]; return x?.id ?? x?.name ?? i + 1; };
function differences(dbValue, fileValue, path, out = []) {
  if (isDeepStrictEqual(dbValue, fileValue)) return out;
  if (dbValue && fileValue && typeof dbValue === "object" && typeof fileValue === "object") {
    const keys = new Set([...Object.keys(dbValue), ...Object.keys(fileValue)]);
    for (const k of keys) differences(dbValue[k], fileValue[k], `${path} > ${Array.isArray(dbValue) ? label(dbValue, Number(k)) : k}`, out);
  } else out.push({ path, dbValue, fileValue });
  return out;
}
// Show a short piece of text around the first character that differs.
function excerpt(value, other) {
  if (value === undefined) return "(not there)";
  const a = JSON.stringify(value), b = JSON.stringify(other) ?? "";
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const start = Math.max(0, i - 30);
  return `${start ? "..." : ""}${a.slice(start, i + 40)}${a.length > i + 40 ? "..." : ""}`;
}

const drift = Object.keys(live).flatMap((name) => differences(norm(live[name]), norm(fromFiles[name]), name));
if (drift.length === 0) ok("data/*.json matches the database");
else {
  fail(`The database and data/*.json differ in ${drift.length} place(s):`);
  for (const d of drift.slice(0, 10)) {
    console.log(`          ${d.path}`);
    console.log(`            database: ${excerpt(d.dbValue, d.fileValue)}`);
    console.log(`            files:    ${excerpt(d.fileValue, d.dbValue)}`);
  }
  if (drift.length > 10) console.log(`          ...and ${drift.length - 10} more`);
  console.log("        If the FILES are right (you just unzipped a new version): npm run reseed");
  console.log("          (replaces the database; visitor suggestions and view counts are deleted)");
  console.log("        If the DATABASE is right (you just edited in /admin):      npm run export");
  console.log("          (overwrites data/*.json)");
}

// 3. Pictures for every body
const bodies = readJson("bodies.json").map((b) => b.id);
const missing = [...bodies, "saturn_ring"].filter((id) => !existsSync(join(root, "public/textures", id === "saturn_ring" ? "saturn_ring.png" : `${id}.jpg`)));
missing.length === 0 ? ok(`textures present for ${bodies.length} bodies and Saturn's ring`) : fail(`missing textures: ${missing.join(", ")}`);

// 4. Credits finished
const sources = read("SOURCES.md");
/CONFIRM BEFORE SUBMITTING/.test(sources) ? warn("SOURCES.md still has the 'CONFIRM BEFORE SUBMITTING' note about textures. Check it, then delete the note.") : ok("texture credits confirmed");
/still to check|add where you downloaded/i.test(sources) ? fail("SOURCES.md still has to-do lines") : ok("SOURCES.md has no to-do lines");

// 5. Git hygiene
const ignore = read(".gitignore");
["node_modules", "data/*.db"].every((line) => ignore.includes(line)) ? ok(".gitignore keeps node_modules and the database out of git") : fail(".gitignore must list node_modules/ and data/*.db");

// 6. Admin password
process.env.ADMIN_PASSWORD
  ? ok("ADMIN_PASSWORD is set in this terminal")
  : warn("ADMIN_PASSWORD is not set here. That is fine locally, but you must set it on the host (render.yaml does this).");

console.log(failed ? `\n${failed} problem(s) to fix.` : "\nAll good. Run npm test as well.");
process.exit(failed ? 1 : 0);
