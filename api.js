// The web app: public API, admin API and static files.
import express from "express";
import { fileURLToPath } from "node:url";
import * as m from "./db.js";
import { adminRouter, adminAuth } from "./admin.js";
import { str, bad, notFound, rateLimit } from "./util.js";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  if (process.env.TRUST_PROXY) app.set("trust proxy", 1); // set it when deployed behind a proxy such as Render
  // Hosts ping this to see the app is alive. It sits before the HTTPS redirect because the check itself is plain HTTP.
  app.get("/healthz", (req, res) => {
    m.db.prepare("SELECT 1").get();
    res.json({ ok: true });
  });
  // With FORCE_HTTPS=1 (set it on the host) every request is sent to HTTPS, which protects the admin password.
  app.use((req, res, next) => {
    if (!process.env.FORCE_HTTPS) return next();
    if (!req.secure) return res.redirect(308, `https://${req.get("host")}${req.originalUrl}`);
    res.set("Strict-Transport-Security", "max-age=15552000");
    next();
  });
  app.use((req, res, next) => {
    res.set({ "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin" });
    next();
  });
  app.use(express.json({ limit: "20kb" }));
  app.use(express.static(here("./public")));
  app.use("/vendor", express.static(here("./node_modules/aframe/dist")));
  app.use("/admin", adminAuth, express.static(here("./admin")));

  // ----- Read -----
  app.get("/api/bodies", (req, res) => res.json(m.loadBodies()));
  app.get("/api/bodies/:id", (req, res) => {
    const [body] = m.loadBodies(req.params.id);
    if (!body) throw notFound("Body not found");
    res.json(body);
  });

  // General trivia, or trivia about one body with ?body=earth
  app.get("/api/trivia", (req, res) => {
    const body = req.query.body ?? null;
    if (body !== null && !m.bodyExists(body)) throw notFound("Body not found");
    const text = m.randomTrivia(body);
    if (!text) throw notFound("No trivia yet");
    res.json({ text });
  });

  app.get("/api/search", (req, res) => {
    const term = str(req.query.q ?? "", "Search", 2, 50);
    const names = new Map(m.loadBodies().map((b) => [b.id, b.name]));
    res.json(m.search(term).map((r) => ({ ...r, body_name: names.get(r.body_id) ?? null })));
  });

  // Two bodies side by side, rows lined up by fact label
  app.get("/api/compare", (req, res) => {
    const [a, b] = [req.query.a, req.query.b].map((x) => m.loadBodies(String(x))[0]);
    if (!a || !b) throw notFound("Both ?a= and ?b= must be body ids, for example ?a=earth&b=mars");
    const labels = [...new Set([...Object.keys(a.facts), ...Object.keys(b.facts)])];
    res.json({
      a: { id: a.id, name: a.name, layers: a.layers.length },
      b: { id: b.id, name: b.name, layers: b.layers.length },
      rows: labels.map((label) => ({ label, a: a.facts[label] ?? null, b: b.facts[label] ?? null })),
    });
  });

  // ----- Write (no accounts: anonymous, validated and rate limited) -----
  app.post("/api/views/:id", rateLimit(120, 60_000), (req, res) => {
    if (!m.bodyExists(req.params.id)) throw notFound("Body not found");
    res.json({ count: m.addView(req.params.id) });
  });
  app.get("/api/stats", (req, res) => {
    const { totalViews, bodies } = m.stats();
    res.json({ totalViews, bodies });
  });

  app.post("/api/suggestions", rateLimit(5, 60 * 60_000, "You have sent several suggestions already. Please try again in an hour."), (req, res) => {
    if (req.body?.website) return res.status(201).json({ ok: true }); // hidden field: only bots fill it, so drop it quietly
    const body = req.body?.body || null;
    if (body !== null && (typeof body !== "string" || !m.bodyExists(body))) throw bad("Unknown body");
    const text = str(req.body?.text, "Your fact", 15, 300);
    res.status(201).json({ ok: true, id: m.addSuggestion(body, text) });
  });

  app.use("/api/admin", adminRouter);
  app.use("/api", (req, res) => res.status(404).json({ error: "Unknown API route" }));

  app.use((err, req, res, next) => {
    if (err.status && err.status < 500) return res.status(err.status).json({ error: err.expose ? err.message : "Bad request" });
    console.error(err);
    res.status(500).json({ error: "Something went wrong on the server" });
  });
  return app;
}
