// Checks for running on a real host: health check, HTTPS redirect, and refusing to start without an admin password.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

process.env.DB_FILE = ":memory:";
process.env.ADMIN_PASSWORD = "test-password";
process.env.TRUST_PROXY = "1";
process.env.FORCE_HTTPS = "1";
const { createApp } = await import("../api.js");

let server, base;
before(() => new Promise((resolve) => {
  server = createApp().listen(0, () => { base = `http://localhost:${server.address().port}`; resolve(); });
}));
after(() => server.close());

test("the health check works over plain HTTP", async () => {
  const res = await fetch(base + "/healthz");
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
});

test("plain HTTP is redirected to HTTPS, and HTTPS gets a security header", async () => {
  const http = await fetch(base + "/admin/", { redirect: "manual", headers: { "x-forwarded-proto": "http" } });
  assert.equal(http.status, 308);
  assert.match(http.headers.get("location"), /^https:\/\/localhost:\d+\/admin\/$/);
  const https = await fetch(base + "/api/bodies", { headers: { "x-forwarded-proto": "https" } });
  assert.equal(https.status, 200);
  assert.match(https.headers.get("strict-transport-security"), /max-age=/);
});

test("production refuses to start without ADMIN_PASSWORD", () => {
  const run = spawnSync(process.execPath, ["server.js"], {
    cwd: fileURLToPath(new URL("..", import.meta.url)), encoding: "utf8", timeout: 15000,
    env: { ...process.env, NODE_ENV: "production", ADMIN_PASSWORD: "", DB_FILE: ":memory:", PORT: "0" },
  });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /ADMIN_PASSWORD/);
});
