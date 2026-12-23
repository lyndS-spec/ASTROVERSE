// The database: SQLite through Node's built-in node:sqlite module (Node 22.13 or newer).
// On the first run it fills itself from the JSON files in data/.
import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const FILE = process.env.DB_FILE || fileURLToPath(new URL("./data/astroverse.db", import.meta.url));
if (FILE !== ":memory:") mkdirSync(dirname(FILE), { recursive: true });

export const db = new DatabaseSync(FILE);
db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
db.exec(`
CREATE TABLE IF NOT EXISTS bodies (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, summary TEXT NOT NULL, color TEXT NOT NULL,
  orbit REAL NOT NULL DEFAULT 0, size REAL NOT NULL DEFAULT 1, period REAL NOT NULL DEFAULT 0,
  nasa_url TEXT, eyes_url TEXT, sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS facts (
  id INTEGER PRIMARY KEY, body_id TEXT NOT NULL REFERENCES bodies(id) ON DELETE CASCADE,
  label TEXT NOT NULL, value TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS layers (
  id INTEGER PRIMARY KEY, body_id TEXT NOT NULL REFERENCES bodies(id) ON DELETE CASCADE,
  name TEXT NOT NULL, r_from REAL NOT NULL, r_to REAL NOT NULL, color TEXT NOT NULL, info TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS tabs (
  id INTEGER PRIMARY KEY, body_id TEXT NOT NULL REFERENCES bodies(id) ON DELETE CASCADE,
  label TEXT NOT NULL, text TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS about (
  id INTEGER PRIMARY KEY, body_id TEXT NOT NULL REFERENCES bodies(id) ON DELETE CASCADE,
  heading TEXT NOT NULL, text TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0
);
-- body_id is NULL for general trivia that is not about one planet
CREATE TABLE IF NOT EXISTS trivia (
  id INTEGER PRIMARY KEY, body_id TEXT REFERENCES bodies(id) ON DELETE CASCADE, text TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS suggestions (
  id INTEGER PRIMARY KEY, body_id TEXT REFERENCES bodies(id) ON DELETE CASCADE, text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS views (
  body_id TEXT PRIMARY KEY REFERENCES bodies(id) ON DELETE CASCADE,
  count INTEGER NOT NULL DEFAULT 0, last_viewed TEXT
);
CREATE INDEX IF NOT EXISTS idx_trivia_body ON trivia(body_id);
CREATE INDEX IF NOT EXISTS idx_suggestions_status ON suggestions(status);
`);

export function tx(fn) {
  db.exec("BEGIN");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

// ---------- Seeding ----------
// The seed files live in data/ (or SEED_DIR). The database is filled from them when it is empty,
// and `npm run export` writes the database back into them, so edits made in the admin page are not lost.
export const SEED_DIR = process.env.SEED_DIR || fileURLToPath(new URL("./data/", import.meta.url));

function seed() {
  if (db.prepare("SELECT COUNT(*) AS n FROM bodies").get().n) return;
  const read = (file) => JSON.parse(readFileSync(join(SEED_DIR, file), "utf8"));
  const bodies = read("bodies.json"), about = read("about.json"), perBody = read("body-trivia.json"), general = read("trivia.json");
  tx(() => {
    const addBody = db.prepare("INSERT INTO bodies (id, name, summary, color, orbit, size, period, nasa_url, eyes_url, sort) VALUES (?,?,?,?,?,?,?,?,?,?)");
    const addFact = db.prepare("INSERT INTO facts (body_id, label, value, sort) VALUES (?,?,?,?)");
    const addLayer = db.prepare("INSERT INTO layers (body_id, name, r_from, r_to, color, info, sort) VALUES (?,?,?,?,?,?,?)");
    const addTab = db.prepare("INSERT INTO tabs (body_id, label, text, sort) VALUES (?,?,?,?)");
    const addAbout = db.prepare("INSERT INTO about (body_id, heading, text, sort) VALUES (?,?,?,?)");
    const addTrivia = db.prepare("INSERT INTO trivia (body_id, text) VALUES (?,?)");
    bodies.forEach((b, i) => {
      const info = about[b.id] || {};
      addBody.run(b.id, b.name, b.summary, b.color, b.orbit ?? 0, b.size ?? 1, b.period ?? 0, info.nasa ?? null, info.eyes ?? null, i);
      Object.entries(b.facts || {}).forEach(([k, v], n) => addFact.run(b.id, k, String(v), n));
      (b.layers || []).forEach((l, n) => addLayer.run(b.id, l.name, l.from, l.to, l.color, l.info, n));
      Object.entries(b.tabs || {}).forEach(([k, v], n) => addTab.run(b.id, k, v, n));
      (info.sections || []).forEach(([heading, text], n) => addAbout.run(b.id, heading, text, n));
      (perBody[b.id] || []).forEach((text) => addTrivia.run(b.id, text));
    });
    general.forEach((text) => addTrivia.run(null, text));
  });
}
seed();

// ---------- Reading ----------
const group = (rows) => {
  const map = new Map();
  for (const row of rows) map.set(row.body_id, [...(map.get(row.body_id) || []), row]);
  return map;
};

// Every body in the same shape the 3D front end has always used, plus "about" and "links".
export function loadBodies(onlyId = null) {
  const bodies = db.prepare("SELECT * FROM bodies WHERE (:id IS NULL OR id = :id) ORDER BY sort").all({ id: onlyId });
  const rows = (table) => group(db.prepare(`SELECT * FROM ${table} WHERE (:id IS NULL OR body_id = :id) ORDER BY sort, id`).all({ id: onlyId }));
  const facts = rows("facts"), layers = rows("layers"), tabs = rows("tabs"), about = rows("about");
  return bodies.map((b) => ({
    id: b.id, name: b.name, summary: b.summary, color: b.color, orbit: b.orbit, size: b.size, period: b.period,
    facts: Object.fromEntries((facts.get(b.id) || []).map((f) => [f.label, f.value])),
    layers: (layers.get(b.id) || []).map((l) => ({ name: l.name, from: l.r_from, to: l.r_to, color: l.color, info: l.info })),
    tabs: Object.fromEntries((tabs.get(b.id) || []).map((t) => [t.label, t.text])),
    about: (about.get(b.id) || []).map((a) => ({ heading: a.heading, text: a.text })),
    links: { nasa: b.nasa_url, eyes: b.eyes_url },
  }));
}
export const bodyExists = (id) => Boolean(db.prepare("SELECT 1 FROM bodies WHERE id = ?").get(id));

export function randomTrivia(bodyId = null) {
  return db.prepare("SELECT text FROM trivia WHERE body_id IS ? ORDER BY RANDOM() LIMIT 1").get(bodyId)?.text ?? null;
}

// Searching: one query across bodies, facts, layers, About text and trivia.
export function search(term) {
  const like = `%${term.replace(/[\\%_]/g, "\\$&")}%`;
  const hit = (cols) => cols.map((c) => `${c} LIKE :q ESCAPE '\\'`).join(" OR ");
  return db.prepare(`
    SELECT 'body' AS type, b.id AS body_id, b.name AS title, b.summary AS text FROM bodies b WHERE ${hit(["b.name", "b.summary"])}
    UNION ALL SELECT 'fact', f.body_id, f.label, f.value FROM facts f WHERE ${hit(["f.label", "f.value"])}
    UNION ALL SELECT 'layer', l.body_id, l.name, l.info FROM layers l WHERE ${hit(["l.name", "l.info"])}
    UNION ALL SELECT 'about', a.body_id, a.heading, a.text FROM about a WHERE ${hit(["a.heading", "a.text"])}
    UNION ALL SELECT 'trivia', t.body_id, 'Trivia', t.text FROM trivia t WHERE ${hit(["t.text"])}
    LIMIT 30`).all({ q: like });
}

// ---------- Views ----------
export function addView(bodyId) {
  db.prepare(`INSERT INTO views (body_id, count, last_viewed) VALUES (?, 1, datetime('now'))
    ON CONFLICT(body_id) DO UPDATE SET count = count + 1, last_viewed = datetime('now')`).run(bodyId);
  return db.prepare("SELECT count FROM views WHERE body_id = ?").get(bodyId).count;
}
export function stats() {
  const bodies = db.prepare(`SELECT b.id, b.name, COALESCE(v.count, 0) AS views FROM bodies b
    LEFT JOIN views v ON v.body_id = b.id ORDER BY views DESC, b.sort`).all();
  return {
    totalViews: bodies.reduce((sum, b) => sum + b.views, 0),
    pendingSuggestions: db.prepare("SELECT COUNT(*) AS n FROM suggestions WHERE status = 'pending'").get().n,
    triviaCount: db.prepare("SELECT COUNT(*) AS n FROM trivia").get().n,
    bodies,
  };
}

// ---------- Suggestions and trivia (written by visitors and by the admin) ----------
export const addSuggestion = (bodyId, text) =>
  Number(db.prepare("INSERT INTO suggestions (body_id, text) VALUES (?, ?)").run(bodyId, text).lastInsertRowid);

export const listSuggestions = (status) =>
  db.prepare(`SELECT s.id, s.body_id, b.name AS body_name, s.text, s.status, s.created_at FROM suggestions s
    LEFT JOIN bodies b ON b.id = s.body_id WHERE (:status IS NULL OR s.status = :status) ORDER BY s.id DESC`).all({ status });

// Approving turns the suggestion into real trivia. It may be edited first.
export function approveSuggestion(id, editedText) {
  return tx(() => {
    const s = db.prepare("SELECT * FROM suggestions WHERE id = ?").get(id);
    if (!s) return null;
    db.prepare("INSERT INTO trivia (body_id, text) VALUES (?, ?)").run(s.body_id, editedText ?? s.text);
    db.prepare("UPDATE suggestions SET status = 'approved' WHERE id = ?").run(id);
    return { ...s, status: "approved" };
  });
}
export const setSuggestionStatus = (id, status) =>
  db.prepare("UPDATE suggestions SET status = ? WHERE id = ?").run(status, id).changes > 0;
export const deleteSuggestion = (id) => db.prepare("DELETE FROM suggestions WHERE id = ?").run(id).changes > 0;

export const listTrivia = (bodyId) =>
  db.prepare(`SELECT t.id, t.body_id, b.name AS body_name, t.text FROM trivia t LEFT JOIN bodies b ON b.id = t.body_id
    WHERE (:b IS NULL OR t.body_id = :b) ORDER BY t.id DESC`).all({ b: bodyId });
export const addTrivia = (bodyId, text) =>
  Number(db.prepare("INSERT INTO trivia (body_id, text) VALUES (?, ?)").run(bodyId, text).lastInsertRowid);
export const updateTrivia = (id, bodyId, text) =>
  db.prepare("UPDATE trivia SET body_id = ?, text = ? WHERE id = ?").run(bodyId, text, id).changes > 0;
export const deleteTrivia = (id) => db.prepare("DELETE FROM trivia WHERE id = ?").run(id).changes > 0;

// ---------- Editing a body (admin) ----------
// Replaces the summary, facts, extra tabs and About sections in one transaction.
export function updateBody(id, { summary, facts, tabs, about }) {
  return tx(() => {
    if (!db.prepare("UPDATE bodies SET summary = ? WHERE id = ?").run(summary, id).changes) return false;
    for (const [table, rows, cols] of [
      ["facts", facts, ["label", "value"]],
      ["tabs", tabs, ["label", "text"]],
      ["about", about, ["heading", "text"]],
    ]) {
      db.prepare(`DELETE FROM ${table} WHERE body_id = ?`).run(id);
      const add = db.prepare(`INSERT INTO ${table} (body_id, ${cols[0]}, ${cols[1]}, sort) VALUES (?,?,?,?)`);
      rows.forEach((row, n) => add.run(id, row[cols[0]], row[cols[1]], n));
    }
    return true;
  });
}

// ---------- Exporting ----------
// The whole database as the four seed files (the same shapes that seed() reads).
export function buildSeed() {
  const bodies = loadBodies();
  const triviaFor = (bodyId) => db.prepare("SELECT text FROM trivia WHERE body_id IS ? ORDER BY id").all(bodyId).map((r) => r.text);
  return {
    "bodies.json": bodies.map((b) => ({
      id: b.id, name: b.name, summary: b.summary, color: b.color, orbit: b.orbit, size: b.size, period: b.period,
      facts: b.facts, layers: b.layers, tabs: b.tabs,
    })),
    "about.json": Object.fromEntries(bodies.map((b) => [b.id, {
      nasa: b.links.nasa, eyes: b.links.eyes, sections: b.about.map((a) => [a.heading, a.text]),
    }])),
    "body-trivia.json": Object.fromEntries(bodies.map((b) => [b.id, triviaFor(b.id)])),
    "trivia.json": triviaFor(null),
  };
}
