import { it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import http from "http";

// Real auth router against one local stand-in for Supabase Auth, PostgREST and
// Resend (no network). /account/email allows 5 calls per IP per 15 minutes, so
// each test uses its own X-Forwarded-For address.
const USER = "00000000-0000-4000-8000-0000000000cc";
const OLD = "old@x.test";
const NEW = "new@x.test";

let fake, server, base;
let calls = [];
let ip = 0;
let state;

beforeAll(async () => {
  fake = http.createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const body = raw ? JSON.parse(raw) : {};
      calls.push({ method: req.method, path: url.pathname, query: url.searchParams, auth: req.headers.authorization, body });
      res.setHeader("content-type", "application/json");
      const send = (status, obj) => { res.statusCode = status; res.end(obj === undefined ? "" : JSON.stringify(obj)); };
      const user = { id: USER, aud: "authenticated", email: state.authEmail };
      const session = (token) => ({ access_token: token, refresh_token: "r", token_type: "bearer", expires_in: 3600, user });

      switch (url.pathname) {
        case "/auth/v1/user":
          return req.headers.authorization === "Bearer session-jwt" ? send(200, user) : send(401, { msg: "bad jwt" });
        case "/auth/v1/token":
          return body.password === "Right1!pw"
            ? send(200, session("reauth-jwt"))
            : send(400, { error_code: "invalid_credentials", msg: "Invalid login credentials" });
        case "/auth/v1/logout":
          return send(204);
        case "/auth/v1/admin/generate_link":
          if (state.linkError) return send(422, state.linkError);
          return send(200, {
            ...user,
            // As GoTrue does for email_change_new: hashed_token is computed from
            // the old address and does not verify; only action_link's token does.
            hashed_token: "useless-hash",
            action_link: "https://p.supabase.co/auth/v1/verify?token=good-hash&type=email_change_new&redirect_to=x",
          });
        case "/auth/v1/verify":
          if (state.partial) return send(200, { code: 200, msg: "Confirmation link accepted." });
          if (body.token_hash !== "good-hash") return send(403, { error_code: "otp_expired", msg: "expired" });
          state.authEmail = NEW;
          return send(200, session("verify-jwt").user ? { ...session("verify-jwt"), user: { ...user, email: NEW } } : {});
        case "/rest/v1/profiles":
          if (req.method === "PATCH") {
            if (state.profileUpdateFails) return send(500, { message: "boom" });
            state.profileEmail = body.email;
            return send(204);
          }
          return send(200, { username: "Hanne", email: state.profileEmail, created_at: null });
        case "/emails":
          return state.mailFails ? send(500, { name: "application_error", message: "down" }) : send(200, { id: "mail-1" });
      }
      send(404, {});
    });
  }).listen(0, "127.0.0.1");
  await new Promise((r) => fake.on("listening", r));
  const fakeUrl = `http://127.0.0.1:${fake.address().port}`;
  process.env.SUPABASE_URL = fakeUrl;
  process.env.SUPABASE_ANON_KEY = "test-anon";
  process.env.SUPABASE_SECRET_KEY = "test-secret";
  process.env.RESEND_BASE_URL = fakeUrl;
  process.env.RESEND_API_KEY = "re_test";
  process.env.APP_URL = "https://app.test";

  const express = (await import("express")).default;
  const cookieParser = (await import("cookie-parser")).default;
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json());
  app.use(cookieParser());
  app.use("/api", (await import("../routes/auth.js")).default);
  server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.on("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});

afterAll(() => { server?.close(); fake?.close(); });
beforeEach(() => {
  calls = [];
  ip += 1;
  state = { authEmail: OLD, profileEmail: OLD };
  process.env.RESEND_API_KEY = "re_test";
});

const request = (method, path, body, { loggedIn = true } = {}) =>
  fetch(`${base}/api${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": `10.0.0.${ip}`,
      host: "evil.test",
      ...(loggedIn && { cookie: "authCookie=session-jwt" }),
    },
    body: body && JSON.stringify(body),
  });
const change = (body, opts) => request("POST", "/account/email", body, opts);
const confirm = (body) => request("POST", "/confirm-email-change", body, { loggedIn: false });
const hit = (path) => calls.filter((c) => c.path === path);
const ask = { newEmail: NEW, password: "Right1!pw" };

it("requires a login", async () => {
  expect((await change(ask, { loggedIn: false })).status).toBe(401);
  expect(calls).toHaveLength(0);
});

it.each([
  ["missing", undefined],
  ["not a string", { a: 1 }],
  ["no @", "nope"],
  ["no domain dot", "a@localhost"],
  ["two addresses", "a@x.test,b@x.test"],
  ["inner space", "a b@x.test"],
  ["markup", "<b>@x.test"],
  ["too long", `${"a".repeat(250)}@x.test`],
])("rejects a bad new address (%s) before checking the password", async (_name, newEmail) => {
  const r = await change({ ...ask, newEmail });
  expect(r.status).toBe(422);
  expect(hit("/auth/v1/token")).toHaveLength(0);
  expect(hit("/emails")).toHaveLength(0);
});

it("rejects the address already in use on this account, ignoring case", async () => {
  const r = await change({ ...ask, newEmail: " OLD@x.test " });
  expect(r.status).toBe(422);
  expect((await r.json()).error).toMatch(/already your email/i);
});

it("requires a password", async () => {
  for (const password of [undefined, "", { a: 1 }]) {
    expect((await change({ ...ask, password })).status).toBe(422);
  }
  expect(hit("/auth/v1/token")).toHaveLength(0);
});

it("refuses a wrong password with 403 (401 would log the client out) and sends nothing", async () => {
  const r = await change({ ...ask, password: "wrong" });
  expect(r.status).toBe(403);
  expect(hit("/auth/v1/admin/generate_link")).toHaveLength(0);
  expect(hit("/emails")).toHaveLength(0);
});

it("emails a working link to the new address only and changes nothing yet", async () => {
  const r = await change({ ...ask, newEmail: " New@X.test " });
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({ success: true, sentTo: NEW });

  expect(hit("/auth/v1/token")[0].body.email).toBe(OLD);
  const link = hit("/auth/v1/admin/generate_link")[0];
  expect(link.auth).toBe("Bearer test-secret");
  expect(link.body).toMatchObject({ type: "email_change_new", email: OLD, new_email: NEW });

  const mails = hit("/emails");
  expect(mails).toHaveLength(1);
  expect(mails[0].body.to).toBe(NEW);
  for (const part of [mails[0].body.text, mails[0].body.html]) {
    expect(part).toContain("https://app.test/confirm-email?token_hash=good-hash");
    expect(part).not.toContain("useless-hash");
    expect(part).not.toContain("evil.test");
  }
  expect(state).toMatchObject({ authEmail: OLD, profileEmail: OLD });
});

it("ends the extra session the password check opened", async () => {
  await change(ask);
  const out = hit("/auth/v1/logout");
  expect(out).toHaveLength(1);
  expect(out[0].auth).toBe("Bearer reauth-jwt");
  expect(out[0].query.get("scope")).toBe("local");
});

it("says so when another account has the address", async () => {
  state.linkError = { error_code: "email_exists", msg: "already registered" };
  const r = await change(ask);
  expect(r.status).toBe(409);
  expect(hit("/emails")).toHaveLength(0);
});

it("reports an email that could not be sent", async () => {
  state.mailFails = true;
  const r = await change(ask);
  expect(r.status).toBe(502);
  expect((await r.json()).success).toBe(false);
});

it("answers 503 when email sending is not configured", async () => {
  delete process.env.RESEND_API_KEY;
  expect((await change(ask)).status).toBe(503);
  expect(hit("/auth/v1/admin/generate_link")).toHaveLength(0);
});

it("limits attempts", async () => {
  const codes = [];
  for (let i = 0; i < 6; i++) codes.push((await change({ ...ask, password: "wrong" })).status);
  expect(codes).toEqual([403, 403, 403, 403, 403, 429]);
});

it("confirming updates the profile, warns the old address and logs nobody in", async () => {
  const r = await confirm({ tokenHash: "good-hash" });
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({ success: true, email: NEW });
  expect(hit("/auth/v1/verify")[0].body).toMatchObject({ token_hash: "good-hash", type: "email_change" });

  const patch = calls.find((c) => c.path === "/rest/v1/profiles" && c.method === "PATCH");
  expect(patch.query.get("user_id")).toBe(`eq.${USER}`);
  expect(patch.body).toEqual({ email: NEW });

  expect(hit("/emails").map((m) => m.body.to)).toEqual([OLD]);
  expect(r.headers.get("set-cookie")).toBeNull();
  const out = hit("/auth/v1/logout")[0];
  expect(out.auth).toBe("Bearer verify-jwt");
  expect(out.query.get("scope")).toBe("local");
});

it("rejects missing, malformed and expired tokens without touching the profile", async () => {
  expect((await confirm({})).status).toBe(422);
  expect((await confirm({ tokenHash: { a: 1 } })).status).toBe(422);
  expect((await confirm({ tokenHash: "stale" })).status).toBe(400);
  expect(hit("/rest/v1/profiles")).toHaveLength(0);
});

it("does not claim success when Supabase only half-confirms the change", async () => {
  state.partial = true;
  const r = await confirm({ tokenHash: "good-hash" });
  expect(r.status).toBe(500);
  expect(hit("/rest/v1/profiles")).toHaveLength(0);
});

it("still succeeds when the notice or profile copy fails; the next profile load repairs it", async () => {
  state.mailFails = true;
  state.profileUpdateFails = true;
  expect((await confirm({ tokenHash: "good-hash" })).status).toBe(200);
  expect(state.profileEmail).toBe(OLD);

  state.profileUpdateFails = false;
  const r = await request("GET", "/profile");
  expect((await r.json()).email).toBe(NEW);
  expect(state.profileEmail).toBe(NEW);
});

it("loading a profile that is in sync writes nothing", async () => {
  await request("GET", "/profile");
  expect(calls.filter((c) => c.method === "PATCH")).toHaveLength(0);
});
