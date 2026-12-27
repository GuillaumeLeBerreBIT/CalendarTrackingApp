import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import http from "http";
vi.mock("../utils/notifications.js", () => ({ notifyUsers: vi.fn().mockResolvedValue(undefined) }));
vi.mock("../utils/google.js", () => ({ syncEventToGoogle: vi.fn() }));

// Real auth, events and groups routers against a small stateful stand-in for
// Supabase Auth and PostgREST (no network).
const id = (c) => `00000000-0000-4000-8000-0000000000${c}`;
const ME = id("aa"), MATE = id("bb"), STRANGER = id("cc"), PENDING = id("dd");
const PASSWORD = "Right1!pw";

let tables, log, authState, fake, server, base, notifyUsers;
let ip = 0;

function reset() {
  log = [];
  authState = { refreshable: true, logoutFails: false, validJwt: true };
  tables = {
    profiles: [ME, MATE, STRANGER, PENDING].map((u) => ({ user_id: u, username: u.slice(-2), email: `${u.slice(-2)}@x.test` })),
    groups: [{ groups_id: 7, groups_title: "Seven" }],
    profiles_groups: [
      { user_id: ME, groups_id: 7, role: "admin", invite_status: "accepted" },
      { user_id: MATE, groups_id: 7, role: "member", invite_status: "accepted" },
      { user_id: PENDING, groups_id: 7, role: "member", invite_status: "pending" },
      { user_id: STRANGER, groups_id: 8, role: "admin", invite_status: "accepted" },
    ],
    events: [
      { event_id: 1, groups_id: 7, created_by: ME, event_title: "Group" },
      { event_id: 2, groups_id: 8, created_by: STRANGER, event_title: "Other group" },
      { event_id: 3, groups_id: null, created_by: ME, event_title: "Personal" },
      { event_id: 4, groups_id: null, created_by: ME, event_title: "Series", start_date: "2026-01-05", recurrence_rule: "FREQ=WEEKLY" },
    ],
    profiles_events: [
      { user_id: MATE, event_id: 1, rsvp_status: "going" },
      { user_id: MATE, event_id: 2, rsvp_status: "going" },
      { user_id: MATE, event_id: 3, rsvp_status: "going" },
      { user_id: ME, event_id: 4, rsvp_status: "going" },
      { user_id: STRANGER, event_id: 4, rsvp_status: "going" },
    ],
    event_overrides: [],
  };
}

beforeAll(async () => {
  fake = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const url = new URL(req.url, "http://x");
      const body = raw ? JSON.parse(raw) : null;
      const auth = String(req.headers.authorization || "").replace("Bearer ", "");
      log.push({ method: req.method, path: url.pathname, query: url.searchParams, auth, body });
      res.setHeader("content-type", "application/json");
      const send = (status, obj) => { res.statusCode = status; res.end(obj === undefined ? "" : JSON.stringify(obj)); };
      const session = (user, token) => ({ access_token: token, refresh_token: "r2", token_type: "bearer", expires_in: 3600, user: { id: user } });

      if (url.pathname === "/auth/v1/user") {
        return authState.validJwt ? send(200, { id: auth, email: `${auth.slice(-2)}@x.test` }) : send(401, { msg: "expired" });
      }
      if (url.pathname === "/auth/v1/token") {
        if (url.searchParams.get("grant_type") === "refresh_token") {
          return authState.refreshable ? send(200, session(ME, "fresh-jwt")) : send(400, { error_code: "refresh_token_not_found", msg: "x" });
        }
        return body.password === PASSWORD ? send(200, session(ME, "login-jwt")) : send(400, { error_code: "invalid_credentials", msg: "Invalid login credentials" });
      }
      if (url.pathname === "/auth/v1/verify") {
        return body.token_hash === "good"
          ? send(200, { ...session(ME, "recovery-jwt"), user: { id: ME, email: "AA@x.test" } })
          : send(403, { error_code: "otp_expired", msg: "x" });
      }
      if (url.pathname.startsWith("/auth/v1/admin/users/")) return send(200, { id: ME });
      if (url.pathname === "/auth/v1/logout") return authState.logoutFails || auth === "expired-jwt" ? send(500, { msg: "x" }) : send(204);

      const name = url.pathname.replace("/rest/v1/", "");
      const match = (r) => [...url.searchParams].every(([k, v]) => {
        if (v.startsWith("eq.")) return String(r[k]) === v.slice(3);
        if (v.startsWith("neq.")) return String(r[k]) !== v.slice(4);
        if (v.startsWith("in.(")) return v.slice(4, -1).split(",").map((x) => x.replace(/"/g, "")).includes(String(r[k]));
        return true;
      });
      const table = (tables[name] ??= []);
      let rows = table.filter(match);
      if (req.method === "HEAD") { res.setHeader("content-range", `*/${rows.length}`); return res.end(); }
      if (req.method === "POST") {
        rows = [].concat(body).map((r) => (name === "events" ? { event_id: 50, ...r } : r));
        table.push(...rows);
      } else if (req.method === "PATCH") rows.forEach((r) => Object.assign(r, body));
      else if (req.method === "DELETE") tables[name] = table.filter((r) => !rows.includes(r));
      if (String(req.headers.accept).includes("pgrst.object")) return send(200, rows[0] ?? null);
      send(200, rows);
    });
  }).listen(0, "127.0.0.1");
  await new Promise((r) => fake.on("listening", r));
  Object.assign(process.env, {
    SUPABASE_URL: `http://127.0.0.1:${fake.address().port}`, SUPABASE_ANON_KEY: "anon", SUPABASE_SECRET_KEY: "secret",
    RESEND_API_KEY: "re_x", APP_URL: "https://app.test",
  });
  const express = (await import("express")).default;
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json());
  app.use((await import("cookie-parser")).default());
  for (const r of ["auth", "events", "groups"]) app.use("/api", (await import(`../routes/${r}.js`)).default);
  ({ notifyUsers } = await import("../utils/notifications.js"));
  server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.on("listening", r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
afterAll(() => { server?.close(); fake?.close(); });
beforeEach(() => { reset(); vi.clearAllMocks(); });

// A new address for every request, so only per-account limits can apply.
const call = (method, path, body, cookie = `authCookie=${ME}`) => fetch(`${base}${path}`, {
  method,
  headers: { "content-type": "application/json", "x-forwarded-for": `10.1.${(ip += 1) >> 8}.${ip & 255}`, cookie },
  body: body && JSON.stringify(body),
});
const invitees = (eventId) => tables.profiles_events.filter((r) => r.event_id === eventId).map((r) => r.user_id).sort();
const everyone = [MATE, STRANGER, PENDING].map((userId) => ({ userId }));
const event = { "calendar-title": "Party", startDate: "2027-01-01", endDate: "2027-01-01", participants: everyone };

describe("who can be added to an event", () => {
  it.each([["a personal event", {}], ["a group event", { tagNames: "7" }]])("creating %s adds only people I share a group with", async (_n, extra) => {
    expect((await call("POST", "/parseEvent", { ...event, ...extra })).status).toBe(200);
    expect(invitees(50)).toEqual([ME, MATE].sort());
    expect(notifyUsers.mock.calls.flatMap((c) => c[1])).toEqual([MATE]);
  });

  it("creating an event with a wishlist does too", async () => {
    await call("POST", "/parseEvent", { ...event, wishlist: [] });
    const rpc = log.find((c) => c.path.endsWith("/rpc/create_event_with_wishlist"));
    expect(rpc.body.p_participants.sort()).toEqual([ME, MATE].sort());
  });

  it("editing an event does too", async () => {
    expect((await call("PUT", "/parseEvent/1", { ...event, tagNames: "7" })).status).toBe(200);
    expect(invitees(1)).toEqual([MATE]);
    expect((await call("PUT", "/parseEvent/3", event)).status).toBe(200);
    expect(invitees(3)).toEqual([MATE]);
  });

  it("splitting a series leaves out people I no longer share a group with", async () => {
    const r = await call("PUT", "/parseEvent/4", { ...event, recurrenceScope: "following", occurrenceDate: "2026-01-12" });
    expect(r.status).toBe(200);
    expect(invitees(50)).toEqual([ME]);
  });

  it("limits how many people one request can invite to a group", async () => {
    const many = Array.from({ length: 51 }, (_, i) => ({ user_id: `${ME.slice(0, -3)}${String(i).padStart(3, "0")}` }));
    expect((await call("POST", "/inviteUsers", { groupId: 7, userList: many })).status).toBe(400);
    expect((await call("POST", "/createGroup", { "group-title": "x", usersInvite: many })).status).toBe(400);
    expect(log.filter((c) => c.method === "POST" && /groups/.test(c.path))).toHaveLength(0);
  });
});

describe("password guessing", () => {
  const login = (email, password) => call("POST", "/login", { email, password }, "");

  it("is limited per account across addresses, however the email is written", async () => {
    const codes = [];
    for (let i = 0; i < 11; i++) codes.push((await login(i % 2 ? "Guess@x.test" : " guess@X.test ", "no")).status);
    expect(codes.slice(0, 10).every((c) => c === 400)).toBe(true);
    expect(codes[10]).toBe(429);
    const blocked = await login("guess@x.test", PASSWORD);
    expect(blocked.status).toBe(429);
    expect((await blocked.json()).error).toMatch(/too many/i);
    expect((await login("someone-else@x.test", PASSWORD)).status).toBe(200);
  });

  it("does not count successful logins", async () => {
    for (let i = 0; i < 15; i++) expect((await login("regular@x.test", PASSWORD)).status).toBe(200);
  });

  it("shares one budget between login, account deletion and email change", async () => {
    const cookie = `authCookie=${id("ee")}`;
    for (let i = 0; i < 4; i++) {
      expect((await call("POST", "/account/delete", { password: "no" }, cookie)).status).toBe(403);
      expect((await call("POST", "/account/email", { newEmail: "n@x.test", password: "no" }, cookie)).status).toBe(403);
      if (i < 2) expect((await login("ee@x.test", "no")).status).toBe(400);
    }
    expect((await call("POST", "/account/delete", { password: PASSWORD }, cookie)).status).toBe(429);
    expect((await login("ee@x.test", PASSWORD)).status).toBe(429);
  });
});

describe("password guessing, after a reset", () => {
  it("setting a new password through the emailed link lifts the block", async () => {
    const login = () => call("POST", "/login", { email: "aa@x.test", password: PASSWORD }, "");
    for (let i = 0; i < 10; i++) await call("POST", "/login", { email: "aa@x.test", password: "no" }, "");
    expect((await login()).status).toBe(429);
    const reset = (tokenHash) => call("POST", "/reset-password", { tokenHash, password: "Newpass1!", passwordConfirm: "Newpass1!" }, "");
    expect((await reset("bad")).status).toBe(400);
    expect((await login()).status).toBe(429);
    expect((await reset("good")).status).toBe(200);
    expect((await login()).status).toBe(200);
  });
});

describe("logout", () => {
  const outs = () => log.filter((c) => c.path === "/auth/v1/logout");
  const cleared = (r) => ["authCookie", "refreshToken", "expiresAt", "userId"].every((n) => r.headers.getSetCookie().some((c) => c.startsWith(`${n}=;`)));

  it("ends this session at Supabase", async () => {
    const r = await call("POST", "/logout", null, "authCookie=jwt; refreshToken=r");
    expect(r.status).toBe(200);
    expect(cleared(r)).toBe(true);
    expect(outs().map((c) => [c.auth, c.query.get("scope")])).toEqual([["jwt", "local"]]);
  });

  it.each([["is gone", "refreshToken=r3"], ["has expired", "authCookie=expired-jwt; refreshToken=r4"]])(
    "still ends it when the access token %s", async (_n, cookie) => {
      const r = await call("POST", "/logout", null, cookie);
      expect(cleared(r)).toBe(true);
      expect(outs().at(-1).auth).toBe("fresh-jwt");
    });

  it("always clears the cookies, even if Supabase fails or there is no session", async () => {
    authState.logoutFails = true; authState.refreshable = false;
    for (const cookie of ["authCookie=jwt; refreshToken=r5", ""]) {
      const r = await call("POST", "/logout", null, cookie);
      expect(r.status).toBe(200);
      expect(cleared(r)).toBe(true);
    }
  });

  it("cannot be triggered by a link or image", async () => {
    expect((await call("GET", "/logout")).status).toBe(404);
  });
});

describe("leaving a group", () => {
  const eventsOfMate = () => tables.profiles_events.filter((r) => r.user_id === MATE).map((r) => r.event_id).sort();

  it("a removed member loses their replies to that group's events only", async () => {
    expect((await call("DELETE", `/groups/7/members/${MATE}`)).status).toBe(200);
    expect(eventsOfMate()).toEqual([2, 3]);
  });

  it("so does a member who leaves", async () => {
    expect((await call("POST", "/groups/7/leave", null, `authCookie=${MATE}`)).status).toBe(200);
    expect(eventsOfMate()).toEqual([2, 3]);
  });

  it("nothing is removed when the caller may not remove members", async () => {
    expect((await call("DELETE", `/groups/7/members/${ME}`, null, `authCookie=${MATE}`)).status).toBe(403);
    expect(tables.profiles_events).toHaveLength(5);
  });
});
