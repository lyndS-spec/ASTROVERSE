// The export and the seeding must be exact opposites, or admin edits would drift or get lost.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const exportTo = (dir, seedDir) => {
  const run = spawnSync(process.execPath, ["--disable-warning=ExperimentalWarning", "scripts/export-seed.js"], {
    cwd: root, encoding: "utf8", timeout: 20000,
    env: { ...process.env, DB_FILE: ":memory:", EXPORT_DIR: dir, ...(seedDir ? { SEED_DIR: seedDir } : {}) },
  });
  assert.equal(run.status, 0, run.stderr);
  return run.stdout;
};

test("seed files -> database -> export -> database -> export gives identical files", () => {
  const first = mkdtempSync(join(tmpdir(), "astro-1-"));
  const second = mkdtempSync(join(tmpdir(), "astro-2-"));
  exportTo(first);          // seeds from data/*.json, writes the export
  exportTo(second, first);  // seeds from that export, writes it again
  const names = readdirSync(first).sort();
  assert.deepEqual(names, ["about.json", "bodies.json", "body-trivia.json", "trivia.json"]);
  for (const name of names) assert.equal(readFileSync(join(second, name), "utf8"), readFileSync(join(first, name), "utf8"), name);
});

test("the export holds everything the app shows", () => {
  const dir = mkdtempSync(join(tmpdir(), "astro-3-"));
  const message = exportTo(dir);
  assert.match(message, /Exported 9 bodies/);
  const bodies = JSON.parse(readFileSync(join(dir, "bodies.json"), "utf8"));
  assert.equal(bodies.length, 9);
  assert.ok(bodies.every((b) => b.layers.length >= 3 && b.facts.Diameter && (b.id === "sun" || b.facts.Moons !== undefined) && Object.keys(b.tabs).length === 3));
  const about = JSON.parse(readFileSync(join(dir, "about.json"), "utf8"));
  assert.ok(Object.values(about).every((a) => a.sections.length >= 4 && a.nasa && a.eyes));
});
