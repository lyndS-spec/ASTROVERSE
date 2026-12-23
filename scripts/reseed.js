// Wipes the database and rebuilds it from data/*.json. This also deletes suggestions and view counts.
import { rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
const file = process.env.DB_FILE || fileURLToPath(new URL("../data/astroverse.db", import.meta.url));
for (const suffix of ["", "-wal", "-shm"]) rmSync(file + suffix, { force: true });
await import("../db.js");
console.log("Database rebuilt from data/*.json");
