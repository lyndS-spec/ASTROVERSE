// Run with: npm test   (uses a temporary in-memory database)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";

process.env.DB_FILE = ":memory:";
process.env.ADMIN_PASSWORD = "test-password";
const { createApp } = await import("../api.js");

let server, base;
before(() => new Promise((resolve) => {
  server = createApp().listen(0, () => { base = `http://localhost:${server.address().port}`; resolve(); });
}));
after(() => server.close());

const auth = { authorization: `Basic ${Buffer.from("admin:test-password").toString("base64")}` };
const call = async (path, { method = "GET", body, headers = {} } = {}) => {
  const res = await fetch(base + path, {
    method, headers: { "content-type": "application/json", ...headers }, body: body && JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
};

test("bodies come from the database in the shape the 3D page expects", async () => {
  const { status, data } = await call("/api/bodies");
  assert.equal(status, 200);
  assert.equal(data.length, 9);
  const sun = data.find((b) => b.id === "sun");
  assert.equal(sun.layers.length, 6);
  assert.ok(sun.layers.every((l) => typeof l.from === "number" && typeof l.to === "number" && l.color));
  assert.ok(sun.facts && sun.tabs && Array.isArray(sun.about));
  assert.equal(data.find((b) => b.id === "earth").layers.length, 4);
});

test("one body, and a clean 404 for an unknown one", async () => {
  assert.equal((await call("/api/bodies/mars")).data.name, "Mars");
  assert.equal((await call("/api/bodies/pluto")).status, 404);
});

test("trivia: general, per body, unknown body", async () => {
  assert.ok((await call("/api/trivia")).data.text);
  assert.ok((await call("/api/trivia?body=sun")).data.text);
  assert.equal((await call("/api/trivia?body=nope")).status, 404);
});

test("search finds text and rejects too-short searches", async () => {
  const hit = await call("/api/search?q=iron");
  assert.equal(hit.status, 200);
  assert.ok(hit.data.length > 0 && hit.data.every((r) => r.type && "body_id" in r));
  assert.equal((await call("/api/search?q=a")).status, 400);
  assert.equal((await call("/api/search?q=%25%25")).data.length, 0); // "%%" is searched literally, not as a wildcard
});

test("compare lines two bodies up by fact label", async () => {
  const { status, data } = await call("/api/compare?a=earth&b=mars");
  assert.equal(status, 200);
  assert.equal(data.a.name, "Earth");
  assert.ok(data.rows.some((r) => r.label === "Moons" && r.a && r.b));
  assert.equal((await call("/api/compare?a=earth")).status, 404);
});

test("views are counted and show up in the stats", async () => {
  assert.equal((await call("/api/views/venus", { method: "POST" })).data.count, 1);
  assert.equal((await call("/api/views/venus", { method: "POST" })).data.count, 2);
  assert.equal((await call("/api/views/nope", { method: "POST" })).status, 404);
  const stats = (await call("/api/stats")).data;
  assert.equal(stats.bodies[0].id, "venus");
  assert.equal(stats.totalViews, 2);
});

test("admin needs the password", async () => {
  assert.equal((await call("/api/admin/stats")).status, 401);
  assert.equal((await call("/api/admin/stats", { headers: { authorization: "Basic " + Buffer.from("admin:wrong").toString("base64") } })).status, 401);
  assert.equal((await call("/api/admin/stats", { headers: auth })).status, 200);
});

test("a visitor suggestion goes through review and becomes trivia", async () => {
  const bad = await call("/api/suggestions", { method: "POST", body: { body: "mars", text: "too short" } });
  assert.equal(bad.status, 400);
  const bot = await call("/api/suggestions", { method: "POST", body: { body: "mars", text: "I am a bot filling the hidden field", website: "spam.example" } });
  assert.equal(bot.status, 201); // looks fine to the bot, but nothing is stored

  const text = "Mars has the tallest volcano in the solar system, Olympus Mons.";
  const sent = await call("/api/suggestions", { method: "POST", body: { body: "mars", text } });
  assert.equal(sent.status, 201);

  const pending = (await call("/api/admin/suggestions", { headers: auth })).data;
  assert.equal(pending.length, 1); // the bot's message was dropped
  assert.equal(pending[0].text, text);

  const before = (await call("/api/admin/trivia?body=mars", { headers: auth })).data.length;
  assert.equal((await call(`/api/admin/suggestions/${sent.data.id}/approve`, { method: "POST", headers: auth, body: {} })).status, 200);
  const after = (await call("/api/admin/trivia?body=mars", { headers: auth })).data;
  assert.equal(after.length, before + 1);
  assert.equal((await call("/api/admin/suggestions", { headers: auth })).data.length, 0);
});

test("admin can add, edit and delete trivia", async () => {
  const made = await call("/api/admin/trivia", { method: "POST", headers: auth, body: { body: null, text: "A day on Mercury lasts about 59 Earth days." } });
  assert.equal(made.status, 201);
  const edit = await call(`/api/admin/trivia/${made.data.id}`, { method: "PUT", headers: auth, body: { body: "mercury", text: "A day on Mercury lasts about 59 Earth days." } });
  assert.equal(edit.status, 200);
  assert.equal((await call(`/api/admin/trivia/${made.data.id}`, { method: "DELETE", headers: auth })).status, 204);
  assert.equal((await call(`/api/admin/trivia/${made.data.id}`, { method: "DELETE", headers: auth })).status, 404);
});

test("admin can edit a body's written content, and visitors see it", async () => {
  const body = (await call("/api/bodies/earth")).data;
  const summary = "The third planet from the Sun, and the only world we know has life.";
  const saved = await call("/api/admin/bodies/earth", { method: "PUT", headers: auth, body: {
    summary,
    facts: Object.entries(body.facts).map(([label, value]) => ({ label, value })),
    tabs: Object.entries(body.tabs).map(([label, text]) => ({ label, text })),
    about: body.about,
  } });
  assert.equal(saved.status, 200);
  assert.equal((await call("/api/bodies/earth")).data.summary, summary);
  const empty = await call("/api/admin/bodies/earth", { method: "PUT", headers: auth, body: { summary: "", facts: [], tabs: [], about: [] } });
  assert.equal(empty.status, 400);
});
