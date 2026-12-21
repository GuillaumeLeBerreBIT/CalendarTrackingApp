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
