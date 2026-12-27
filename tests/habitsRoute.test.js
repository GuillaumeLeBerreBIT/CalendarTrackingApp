import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import http from "http";
import { habitToday, editableFrom } from "../utils/habitDates.js";

// Real habits router against a local Supabase stand-in (no network).
export const ME = "00000000-0000-4000-8000-0000000000aa";
export const OTHER = "00000000-0000-4000-8000-0000000000bb";

const addDays = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);

let tables;
function resetTables() {
  tables = {
    habits: [
      { habit_id: 1, user_id: ME, title: "Read", frequency: "daily", weekly_target: null, xp_value: 10, groups_id: null, challenge_id: null },
      { habit_id: 2, user_id: ME, title: "Run", frequency: "weekly", weekly_target: 3, xp_value: 20, groups_id: null, challenge_id: null },
      { habit_id: 3, user_id: OTHER, title: "Not mine", frequency: "daily", weekly_target: null, xp_value: 10, groups_id: null, challenge_id: null },
    ],
    habit_completions: [],
    xp_transactions: [],
    group_challenges: [],
    pacts: [],
    profiles: [{ user_id: ME, total_xp: 0 }],
  };
}
resetTables();

let fake, server, base;
let nextId = 1;
let rejectInsertOnce = false; // simulate a lost double-tap race (unique violation)

function handleRest(req, res, url, body) {
  const name = url.pathname.replace("/rest/v1/", "");
  const table = (tables[name] ??= []);
  const filter = (rows) => {
    for (const [k, v] of url.searchParams) {
      if (k === "select" || k === "order" || k === "limit") continue;
      if (v.startsWith("eq.")) rows = rows.filter((r) => String(r[k]) === v.slice(3));
      else if (v.startsWith("gte.")) rows = rows.filter((r) => String(r[k]) >= v.slice(4));
      else if (v.startsWith("in.(")) { const ids = v.slice(4, -1).split(","); rows = rows.filter((r) => ids.includes(String(r[k]))); }
    }
    return rows;
  };
  const wantsObject = String(req.headers.accept || "").includes("vnd.pgrst.object");
  const send = (status, rows) => {
    res.statusCode = status;
    if (wantsObject) {
      if (rows.length !== 1) { res.statusCode = 406; return res.end(JSON.stringify({ code: "PGRST116", message: "no rows", details: "", hint: null })); }
      return res.end(JSON.stringify(rows[0]));
    }
    res.end(JSON.stringify(rows));
  };

  if (req.method === "GET") {
    let rows = filter([...table]);
    const order = url.searchParams.get("order");
    if (order) {
      const [col, dir] = order.split(".");
      rows.sort((a, b) => (a[col] < b[col] ? -1 : a[col] > b[col] ? 1 : 0) * (dir === "desc" ? -1 : 1));
    }
    return send(200, rows);
  }
  if (req.method === "POST") {
    const items = Array.isArray(body) ? body : [body];
    if (name === "habit_completions") {
      const dup = items.some((i) => rejectInsertOnce || table.some((r) => r.habit_id === i.habit_id && r.user_id === i.user_id && r.completed_date === i.completed_date));
      if (dup) {
        rejectInsertOnce = false;
        res.statusCode = 409;
        return res.end(JSON.stringify({ code: "23505", message: "duplicate key value violates unique constraint", details: "", hint: null }));
      }
    }
    const rows = items.map((i) => ({ id: nextId++, is_backfill: false, ...i }));
    table.push(...rows);
    return send(201, rows);
  }
  if (req.method === "DELETE") {
    const gone = filter([...table]);
    tables[name] = table.filter((r) => !gone.includes(r));
    return send(200, gone);
  }
  if (req.method === "PATCH") {
    const rows = filter([...table]);
    rows.forEach((r) => Object.assign(r, body));
    return send(200, rows);
  }
  res.statusCode = 405; res.end("{}");
}

beforeAll(async () => {
  fake = http.createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    res.setHeader("content-type", "application/json");
    if (url.pathname === "/auth/v1/user") {
      const token = String(req.headers.authorization || "").replace("Bearer ", "");
      return res.end(JSON.stringify({ id: token, aud: "authenticated" }));
    }
    if (url.pathname.startsWith("/rest/v1/rpc/")) return res.end("null");
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => handleRest(req, res, url, raw ? JSON.parse(raw) : null));
  }).listen(0, "127.0.0.1");
  await new Promise((r) => fake.on("listening", r));
  process.env.SUPABASE_URL = `http://127.0.0.1:${fake.address().port}`;
  process.env.SUPABASE_ANON_KEY = "test-anon";
  process.env.SUPABASE_SECRET_KEY = "test-secret";

  const express = (await import("express")).default;
  const cookieParser = (await import("cookie-parser")).default;
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use("/api", (await import("../routes/habits.js")).default);
  server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.on("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});

afterAll(() => { server?.close(); fake?.close(); });
beforeEach(() => { resetTables(); rejectInsertOnce = false; });

const call = (method, path, user = ME) =>
  fetch(`${base}/api${path}`, { method, headers: { cookie: `authCookie=${user}; refreshToken=r; expiresAt=9999999999; userId=${user}` } });

describe("GET /habits window", () => {
  it("returns the server's today and the editable window start", async () => {
    const body = await (await call("GET", "/habits")).json();
    expect(body.success).toBe(true);
    expect(body.today).toBe(habitToday());
    expect(body.editableFrom).toBe(editableFrom(body.today));
  });

  it("keeps completions older than 84 days that are still inside the heatmap", async () => {
    const today = habitToday();
    const old = addDays(editableFrom(today), 1); // ~16 weeks back, past the old 83-day cutoff
    tables.habit_completions.push({ habit_id: 1, user_id: ME, completed_date: old, is_backfill: false });
    const body = await (await call("GET", "/habits")).json();
    const h = body.habits.find((x) => x.habit_id === 1);
    expect(h.completionHistory).toContain(old);
  });
});

// ─── PUT /habits/:id/log/:date (backfill) ────────────────────────────────────

const put = (id, date, user = ME) => call("PUT", `/habits/${id}/log/${date}`, user);
const rows = (id = 1) => tables.habit_completions.filter((r) => r.habit_id === id);
const seed = (id, date, is_backfill = false) =>
  tables.habit_completions.push({ habit_id: id, user_id: ME, completed_date: date, is_backfill });
const groupState = () => JSON.stringify({ x: tables.xp_transactions, c: tables.group_challenges, p: tables.pacts, pr: tables.profiles });

describe("PUT /habits/:id/log/:date", () => {
  beforeEach(() => {
    tables.habits[0].challenge_id = 5;
    tables.habits[0].contribution_value = 1;
    tables.group_challenges.push({ challenge_id: 5, current_value: 4 });
    tables.xp_transactions.push({ id: 1, user_id: ME, habit_id: 1, xp_earned: 10 });
    tables.profiles[0].total_xp = 10;
  });

  it("backfills a past day: flagged row, no XP / challenge / pact change", async () => {
    const day = addDays(habitToday(), -2);
    const before = groupState();
    const body = await (await put(1, day)).json();
    expect(body.success).toBe(true);
    expect(body.completed).toBe(true);
    expect(body.completionHistory).toContain(day);
    expect(rows().map((r) => [r.completed_date, r.is_backfill])).toEqual([[day, true]]);
    expect(groupState()).toBe(before);
  });

  it("toggles it back off on a second call", async () => {
    const day = addDays(habitToday(), -2);
    await put(1, day);
    const body = await (await put(1, day)).json();
    expect(body.completed).toBe(false);
    expect(rows()).toHaveLength(0);
  });

  it("un-logging a day that was logged on time never reverses group credit", async () => {
    const day = addDays(habitToday(), -3);
    seed(1, day, false);
    const before = groupState();
    const body = await (await put(1, day)).json();
    expect(body.completed).toBe(false);
    expect(rows()).toHaveLength(0);
    expect(groupState()).toBe(before);
  });

  it("recomputes the streak when a backfill joins two runs", async () => {
    const t = habitToday();
    seed(1, t); seed(1, addDays(t, -1)); // 2-day run
    seed(1, addDays(t, -3)); seed(1, addDays(t, -4)); seed(1, addDays(t, -5)); // 3-day run
    const body = await (await put(1, addDays(t, -2))).json();
    expect(body.streak).toBe(6);
    expect(body.completedToday).toBe(true);
  });

  it("weekly habit: a backfill in last week extends the weekly streak", async () => {
    const t = habitToday();
    seed(2, t);
    const monday = addDays(t, -((new Date(t + "T00:00:00Z").getUTCDay() + 6) % 7));
    const body = await (await put(2, addDays(monday, -3))).json();
    expect(body.streak).toBe(2);
    expect(body.currentWeekCompletions).toBe(1);
  });

  it("rejects invalid, future and too-old days with 400 and writes nothing", async () => {
    const t = habitToday();
    for (const d of ["2026-02-30", "abc", addDays(t, 1), addDays(editableFrom(t), -1)]) {
      const res = await put(1, d);
      expect(res.status).toBe(400);
    }
    expect(rows()).toHaveLength(0);
  });

  it("404s on another user's habit and writes nothing", async () => {
    const res = await put(3, addDays(habitToday(), -1));
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe("Habit not found.");
    expect(tables.habit_completions).toHaveLength(0);
  });

  it("treats a unique-key violation (double-tap race) as already logged", async () => {
    rejectInsertOnce = true;
    const res = await put(1, addDays(habitToday(), -1));
    expect(res.status).toBe(200);
    expect((await res.json()).completed).toBe(true);
  });

  it("with today's date behaves like POST /habits/:id/log (not a backfill)", async () => {
    const body = await (await put(1, habitToday())).json();
    expect(body.completedToday).toBe(true);
    expect(rows().map((r) => r.is_backfill)).toEqual([false]);
  });
});

describe("linking habits to groups and challenges", () => {
  const send = (method, path, body) => fetch(`${base}/api${path}`, {
    method,
    headers: { "content-type": "application/json", cookie: `authCookie=${ME}` },
    body: JSON.stringify(body),
  });
  const habit = { title: "Push-ups", frequency: "daily" };
  const challenge = (id) => tables.group_challenges.find((c) => c.challenge_id === id);
  beforeEach(() => {
    tables.profiles_groups = [
      { user_id: ME, groups_id: 7, invite_status: "accepted" },
      { user_id: ME, groups_id: 9, invite_status: "pending" },
    ];
    tables.group_challenges = [7, 8, 9].map((g) => ({ challenge_id: g * 10, groups_id: g, current_value: 3 }));
  });

  it.each([
    ["another group's challenge without naming a group", { challenge_id: 80 }],
    ["another group's challenge with its group", { challenge_id: 80, groups_id: 8 }],
    ["another group's challenge under my own group", { challenge_id: 80, groups_id: 7 }],
    ["a challenge of a group I am only invited to", { challenge_id: 90 }],
    ["a group I am not in", { groups_id: 8 }],
  ])("refuses %s, on create and on edit", async (_n, link) => {
    const before = tables.habits.length;
    expect([400, 403]).toContain((await send("POST", "/habits", { ...habit, ...link })).status);
    expect(tables.habits).toHaveLength(before);
    expect([400, 403]).toContain((await send("PUT", "/habits/1", link)).status);
    expect(tables.habits[0]).toMatchObject({ groups_id: null, challenge_id: null });
  });

  it("allows my own group's challenge and caps the contribution", async () => {
    const r = await send("POST", "/habits", { ...habit, groups_id: 7, challenge_id: 70, contribution_value: 1000000 });
    expect(r.status).toBe(200);
    expect((await r.json()).habit).toMatchObject({ groups_id: 7, challenge_id: 70, contribution_value: 100 });
    expect((await send("PUT", "/habits/1", { groups_id: 7, challenge_id: 70, contribution_value: 1000000 })).status).toBe(200);
    expect(tables.habits[0].contribution_value).toBe(100);
  });

  it("still allows removing the links", async () => {
    Object.assign(tables.habits[0], { groups_id: 8, challenge_id: 80 });
    expect((await send("PUT", "/habits/1", { groups_id: null, challenge_id: null })).status).toBe(200);
    expect(tables.habits[0]).toMatchObject({ groups_id: null, challenge_id: null });
  });

  it("logging never moves a challenge of a group I am not in, even if the link is already stored", async () => {
    Object.assign(tables.habits[0], { challenge_id: 80, contribution_value: 1000000 });
    expect((await call("POST", "/habits/1/log")).status).toBe(200);
    expect(challenge(80).current_value).toBe(3);
    tables.xp_transactions = [{ id: 1, user_id: ME, habit_id: 1, xp_earned: 10, created_at: `${habitToday()}T12:00:00Z` }];
    expect((await call("POST", "/habits/1/log")).status).toBe(200);
    expect(challenge(80).current_value).toBe(3);
  });

  it("logging moves my own group's challenge by at most the cap, and back", async () => {
    Object.assign(tables.habits[0], { challenge_id: 70, contribution_value: 1000000 });
    await call("POST", "/habits/1/log");
    expect(challenge(70).current_value).toBe(103);
    tables.xp_transactions = [{ id: 1, user_id: ME, habit_id: 1, xp_earned: 10, created_at: `${habitToday()}T12:00:00Z` }];
    await call("POST", "/habits/1/log");
    expect(challenge(70).current_value).toBe(3);
  });
});
