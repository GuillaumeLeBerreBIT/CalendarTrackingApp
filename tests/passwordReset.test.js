import { it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import http from "http";

// Real auth router against a local Supabase Auth stand-in (no network).
// Rate limits are per-IP and live for the whole file: forgot-password allows 5
// calls and reset-password 10, so keep the call counts below under those.
const USER = "00000000-0000-4000-8000-0000000000bb";
const GOOD = "Newpass1!";

let fake, server, base;
let calls = [];

beforeAll(async () => {
  fake = http.createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const body = raw ? JSON.parse(raw) : {};
      calls.push({
        method: req.method,
        path: url.pathname,
        scope: url.searchParams.get("scope"),
        authorization: req.headers.authorization,
        body,
      });
      res.setHeader("content-type", "application/json");
      if (url.pathname === "/auth/v1/recover") return res.end("{}");
      if (url.pathname === "/auth/v1/verify") {
        if (body.token_hash !== "good-hash") {
          res.statusCode = 403;
          return res.end(JSON.stringify({ code: 403, error_code: "otp_expired", msg: "Token has expired or is invalid" }));
        }
        return res.end(JSON.stringify({
          access_token: "recovery-jwt",
          refresh_token: "r",
          token_type: "bearer",
          expires_in: 3600,
          user: { id: USER, aud: "authenticated" },
        }));
      }
      if (url.pathname === `/auth/v1/admin/users/${USER}`) {
        return res.end(JSON.stringify({ id: USER }));
      }
      if (url.pathname === "/auth/v1/logout") {
        res.statusCode = 204;
        return res.end();
      }
      res.statusCode = 404;
      res.end("{}");
    });
  }).listen(0, "127.0.0.1");
  await new Promise((r) => fake.on("listening", r));
  process.env.SUPABASE_URL = `http://127.0.0.1:${fake.address().port}`;
  process.env.SUPABASE_ANON_KEY = "test-anon";
  process.env.SUPABASE_SECRET_KEY = "test-secret";

  const express = (await import("express")).default;
  const app = express();
  app.use(express.json());
  app.use("/api", (await import("../routes/auth.js")).default);
  server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.on("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});

afterAll(() => { server?.close(); fake?.close(); });
beforeEach(() => { calls = []; });

const post = (path, body) =>
  fetch(`${base}/api${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const hit = (suffix) => calls.filter((c) => c.path.endsWith(suffix));

it("forgot-password asks Supabase to email the address and says success", async () => {
  const r = await post("/forgot-password", { email: "hanne@x.test" });
  expect(r.status).toBe(200);
  expect((await r.json()).success).toBe(true);
  expect(hit("/recover")).toHaveLength(1);
  expect(hit("/recover")[0].body.email).toBe("hanne@x.test");
});

it("forgot-password rejects a malformed email without calling Supabase", async () => {
  const r = await post("/forgot-password", { email: "not-an-email" });
  expect(r.status).toBe(422);
  expect(calls).toHaveLength(0);
});

it("reset-password rejects mismatched passwords before touching Supabase", async () => {
  const r = await post("/reset-password", { tokenHash: "good-hash", password: GOOD, passwordConfirm: "Other1!x" });
  expect(r.status).toBe(422);
  expect(calls).toHaveLength(0);
});

it("reset-password rejects a weak password before touching Supabase", async () => {
  const r = await post("/reset-password", { tokenHash: "good-hash", password: "weak", passwordConfirm: "weak" });
  expect(r.status).toBe(422);
  expect(calls).toHaveLength(0);
});

it("reset-password rejects a missing token", async () => {
  const r = await post("/reset-password", { password: GOOD, passwordConfirm: GOOD });
  expect(r.status).toBe(422);
  expect(calls).toHaveLength(0);
});

it("reset-password with a bad or expired token does not change any password", async () => {
  const r = await post("/reset-password", { tokenHash: "stale-hash", password: GOOD, passwordConfirm: GOOD });
  expect(r.status).toBe(400);
  expect((await r.json()).error).toMatch(/invalid or has expired/i);
  expect(hit(`/admin/users/${USER}`)).toHaveLength(0);
});

it("reset-password sets the password as admin and signs out all sessions", async () => {
  const r = await post("/reset-password", { tokenHash: "good-hash", password: GOOD, passwordConfirm: GOOD });
  expect(r.status).toBe(200);
  expect((await r.json()).success).toBe(true);

  const verify = hit("/verify")[0];
  expect(verify.body).toMatchObject({ token_hash: "good-hash", type: "recovery" });

  const update = hit(`/admin/users/${USER}`)[0];
  expect(update.method).toBe("PUT");
  expect(update.authorization).toBe("Bearer test-secret");
  expect(update.body.password).toBe(GOOD);

  const logout = hit("/logout")[0];
  expect(logout.scope).toBe("global");
  expect(logout.authorization).toBe("Bearer recovery-jwt");
});
