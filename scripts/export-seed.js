// Writes the database back into data/*.json so that admin edits survive a reseed, a fresh clone or a free-plan reset.
//   npm run export            (then commit the changed files in data/)
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { db, buildSeed, SEED_DIR } from "../db.js";

if (!db.prepare("SELECT COUNT(*) AS n FROM bodies").get().n) {
  console.error("The database is empty, so nothing was exported.");
  process.exit(1);
}
const OUT = process.env.EXPORT_DIR || SEED_DIR; // EXPORT_DIR is only used by the tests
const files = buildSeed();
for (const [name, data] of Object.entries(files)) writeFileSync(join(OUT, name), JSON.stringify(data, null, 2) + "\n");
const trivia = files["trivia.json"].length + Object.values(files["body-trivia.json"]).reduce((n, list) => n + list.length, 0);
console.log(`Exported ${files["bodies.json"].length} bodies and ${trivia} trivia facts to ${OUT}`);
