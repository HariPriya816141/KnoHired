const assert = require("node:assert/strict");
const { after, describe, it } = require("node:test");
const express = require("express");
const rateLimit = require("express-rate-limit");
const { configureProxyTrust } = require("../config/proxyTrust");

describe("Render proxy trust and rate limiting", () => {
  const servers = [];

  async function startServer(app) {
    const server = app.listen(0, "127.0.0.1");
    servers.push(server);
    await new Promise((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
    return `http://127.0.0.1:${server.address().port}`;
  }

  after(async () => {
    await Promise.all(servers.filter(server => server.listening).map(server => new Promise(resolve => server.close(resolve))));
  });

  it("trusts one Render proxy hop and rate-limits by the appended client IP", async () => {
    const app = express();
    assert.equal(configureProxyTrust(app, { RENDER: "true" }), 1);
    app.use(rateLimit({ windowMs: 60_000, limit: 1, standardHeaders: false, legacyHeaders: false }));
    app.get("/ip", (req, res) => res.json({ ip: req.ip }));
    const baseUrl = await startServer(app);

    const first = await fetch(`${baseUrl}/ip`, { headers: { "X-Forwarded-For": "198.51.100.44, 203.0.113.77" } });
    assert.equal(first.status, 200);
    assert.deepEqual(await first.json(), { ip: "203.0.113.77" });

    const spoofedPrefix = await fetch(`${baseUrl}/ip`, { headers: { "X-Forwarded-For": "192.0.2.99, 203.0.113.77" } });
    assert.equal(spoofedPrefix.status, 429);

    const differentRenderClient = await fetch(`${baseUrl}/ip`, { headers: { "X-Forwarded-For": "192.0.2.99, 203.0.113.88" } });
    assert.equal(differentRenderClient.status, 200);
    assert.deepEqual(await differentRenderClient.json(), { ip: "203.0.113.88" });
  });

  it("ignores a spoofed forwarded address when RENDER is false", async () => {
    const app = express();
    assert.equal(configureProxyTrust(app, { RENDER: "false" }), false);
    assert.equal(app.get("trust proxy"), false);
    app.get("/ip", (req, res) => res.json({ ip: req.ip }));
    const baseUrl = await startServer(app);

    const response = await fetch(`${baseUrl}/ip`, { headers: { "X-Forwarded-For": "198.51.100.44" } });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ip: "127.0.0.1" });
  });

  it("does not trust forwarded headers when RENDER is absent", async () => {
    const app = express();
    assert.equal(configureProxyTrust(app, {}), false);
    assert.equal(app.get("trust proxy"), false);
    app.get("/ip", (req, res) => res.json({ ip: req.ip }));
    const baseUrl = await startServer(app);

    const response = await fetch(`${baseUrl}/ip`, { headers: { "X-Forwarded-For": "198.51.100.44" } });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ip: "127.0.0.1" });
  });
});
