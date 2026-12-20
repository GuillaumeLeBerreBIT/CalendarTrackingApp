import { describe, it, expect } from "vitest";
import express from "express";
import rateLimit from "express-rate-limit";
import { cloudflareClientIp, isPlausibleIp } from "../utils/clientIp.js";

async function ipSeenBy(enabled, headers) {
  const app = express();
  app.set("trust proxy", 1);
  app.use(cloudflareClientIp(enabled));
  app.get("/ip", (req, res) => res.json({ ip: req.ip }));
  const server = app.listen(0);
  try {
    const { port } = server.address();
    const r = await fetch(`http://127.0.0.1:${port}/ip`, { headers });
    return (await r.json()).ip;
  } finally {
    server.close();
  }
}

describe("cloudflareClientIp", () => {
  it("uses CF-Connecting-IP when enabled", async () => {
    expect(await ipSeenBy(true, { "cf-connecting-ip": "203.0.113.7" })).toBe("203.0.113.7");
  });

  it("supports IPv6 visitors", async () => {
    expect(await ipSeenBy(true, { "cf-connecting-ip": "2001:db8::1" })).toBe("2001:db8::1");
  });

  it("overrides a client-supplied X-Forwarded-For", async () => {
    const ip = await ipSeenBy(true, { "cf-connecting-ip": "203.0.113.7", "x-forwarded-for": "1.2.3.4" });
    expect(ip).toBe("203.0.113.7");
  });

  it("ignores the header when disabled (anyone could send it)", async () => {
    const ip = await ipSeenBy(false, { "cf-connecting-ip": "203.0.113.7" });
    expect(ip).not.toBe("203.0.113.7");
  });

  it("ignores garbage values", async () => {
    const ip = await ipSeenBy(true, { "cf-connecting-ip": "not-an-ip" });
    expect(ip).not.toBe("not-an-ip");
  });

  it("gives different visitors separate rate-limit buckets", async () => {
    const app = express();
    app.set("trust proxy", 1);
    app.use(cloudflareClientIp(true));
    app.use(rateLimit({ windowMs: 60_000, limit: 1, standardHeaders: false, legacyHeaders: false }));
    app.get("/", (_req, res) => res.send("ok"));
    const server = app.listen(0);
    try {
      const { port } = server.address();
      const hit = (ip) => fetch(`http://127.0.0.1:${port}/`, { headers: { "cf-connecting-ip": ip } }).then((r) => r.status);
      expect(await hit("203.0.113.1")).toBe(200);
      expect(await hit("203.0.113.1")).toBe(429);
      expect(await hit("203.0.113.2")).toBe(200);
    } finally {
      server.close();
    }
  });
});

describe("isPlausibleIp", () => {
  it("accepts v4/v6 and rejects junk", () => {
    expect(isPlausibleIp("198.51.100.4")).toBe(true);
    expect(isPlausibleIp("::1")).toBe(true);
    expect(isPlausibleIp("1.2.3.4, 5.6.7.8")).toBe(false);
    expect(isPlausibleIp("<script>")).toBe(false);
    expect(isPlausibleIp(undefined)).toBe(false);
  });
});
