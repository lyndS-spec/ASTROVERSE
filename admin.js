// Admin API and login. Everything under /api/admin and /admin needs the admin password.
import express from "express";
import { createHash, timingSafeEqual, randomBytes } from "node:crypto";
import * as m from "./db.js";
import { str, arr, id, bad, notFound, makeLimiter } from "./util.js";

if (process.env.NODE_ENV === "production" && !process.env.ADMIN_PASSWORD) {
  console.error("ADMIN_PASSWORD must be set when NODE_ENV=production. Refusing to start without it.");
  process.exit(1);
}
const generated = !process.env.ADMIN_PASSWORD;
const password = process.env.ADMIN_PASSWORD || randomBytes(9).toString("base64url");
export const generatedAdminPassword = generated ? password : null;

const digest = (text) => createHash("sha256").update(text).digest();
const same = (a, b) => timingSafeEqual(digest(a), digest(b)); // equal-length hashes, so no timing leak
const failures = makeLimiter(10, 15 * 60 * 1000);

// HTTP Basic auth: the browser shows its own login box. User name is "admin".
export function adminAuth(req, res, next) {
  if (failures.full(req.ip)) return res.status(429).json({ error: "Too many failed logins. Try again in 15 minutes." });
  const [scheme, token = ""] = (req.get("authorization") || "").split(" ");
  if (scheme === "Basic") {
    const decoded = Buffer.from(token, "base64").toString();
    const colon = decoded.indexOf(":");
    if (colon >= 0 && same(decoded.slice(0, colon), "admin") && same(decoded.slice(colon + 1), password)) return next();
    failures.add(req.ip);
  }
  res.set("WWW-Authenticate", 'Basic realm="Astroverse admin", charset="UTF-8"').status(401).json({ error: "Admin login required" });
}

const bodyOrNull = (value) => {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" || !m.bodyExists(value)) throw bad("Unknown body");
  return value;
};

export const adminRouter = express.Router();
adminRouter.use(adminAuth);

adminRouter.get("/stats", (req, res) => res.json(m.stats()));

// Suggestions from visitors
adminRouter.get("/suggestions", (req, res) => {
  const status = req.query.status ?? "pending";
  if (!["pending", "approved", "rejected", "all"].includes(status)) throw bad("Unknown status");
  res.json(m.listSuggestions(status === "all" ? null : status));
});
adminRouter.post("/suggestions/:id/approve", (req, res) => {
  const text = req.body?.text === undefined ? undefined : str(req.body.text, "Text", 10, 300);
  const done = m.approveSuggestion(id(req.params.id), text);
  if (!done) throw notFound();
  res.json(done);
});
adminRouter.post("/suggestions/:id/reject", (req, res) => {
  if (!m.setSuggestionStatus(id(req.params.id), "rejected")) throw notFound();
  res.json({ ok: true });
});
adminRouter.delete("/suggestions/:id", (req, res) => {
  if (!m.deleteSuggestion(id(req.params.id))) throw notFound();
  res.status(204).end();
});

// Trivia: full create, read, update, delete
adminRouter.get("/trivia", (req, res) => res.json(m.listTrivia(req.query.body ? bodyOrNull(req.query.body) : null)));
adminRouter.post("/trivia", (req, res) => {
  const text = str(req.body?.text, "Text", 10, 300);
  res.status(201).json({ id: m.addTrivia(bodyOrNull(req.body.body), text), text });
});
adminRouter.put("/trivia/:id", (req, res) => {
  const text = str(req.body?.text, "Text", 10, 300);
  if (!m.updateTrivia(id(req.params.id), bodyOrNull(req.body.body), text)) throw notFound();
  res.json({ ok: true });
});
adminRouter.delete("/trivia/:id", (req, res) => {
  if (!m.deleteTrivia(id(req.params.id))) throw notFound();
  res.status(204).end();
});

// Editing the written content of a body. Layer shapes stay in the database seed because they drive the 3D model.
adminRouter.put("/bodies/:bodyId", (req, res) => {
  const b = req.body || {};
  const pairs = (list, name, a, b2, maxA, maxB) =>
    arr(list, name, 20).map((row) => ({ [a]: str(row?.[a], `${name} ${a}`, 1, maxA), [b2]: str(row?.[b2], `${name} ${b2}`, 1, maxB) }));
  const clean = {
    summary: str(b.summary, "Summary", 10, 500),
    facts: pairs(b.facts, "Facts", "label", "value", 60, 300),
    tabs: pairs(b.tabs, "Tabs", "label", "text", 40, 600),
    about: pairs(b.about, "About", "heading", "text", 80, 1500),
  };
  if (!m.updateBody(req.params.bodyId, clean)) throw notFound("Unknown body");
  res.json(m.loadBodies(req.params.bodyId)[0]);
});
