import { it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import http from "http";

// Real todo router against a local Supabase stand-in (no network).
const ME = "00000000-0000-4000-8000-0000000000aa";
const OUTSIDER = "00000000-0000-4000-8000-0000000000bb";
let fake, server, base;
let log = [];

beforeAll(async () => {
  fake = http.createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    res.setHeader("content-type", "application/json");
    if (url.pathname === "/auth/v1/user") {
      return res.end(JSON.stringify({ id: String(req.headers.authorization).replace("Bearer ", ""), aud: "authenticated" }));
    }
    const table = url.pathname.replace("/rest/v1/", "");
    log.push({ method: req.method, table, search: url.search });
    const q = (k) => url.searchParams.get(k)?.slice(3);
    let row = null;
    if (table === "task" && q("task_id") === "5") row = { task_id: 5, task_list_id: 1, task_list: { groups_id: 7 } };
    if (table === "profiles_groups" && q("user_id") === ME && q("groups_id") === "7") row = { user_id: ME };
    if (String(req.headers.accept).includes("vnd.pgrst.object")) {
      if (!row) { res.statusCode = 406; return res.end(JSON.stringify({ code: "PGRST116", message: "no rows" })); }
      return res.end(JSON.stringify(row));
    }
    res.end(JSON.stringify(row ? [row] : []));
  }).listen(0, "127.0.0.1");
  await new Promise((r) => fake.on("listening", r));
  process.env.SUPABASE_URL = `http://127.0.0.1:${fake.address().port}`;
  process.env.SUPABASE_ANON_KEY = "test-anon";
  process.env.SUPABASE_SECRET_KEY = "test-secret";
  const express = (await import("express")).default;
  const cookieParser = (await import("cookie-parser")).default;
  const app = express();
  app.use(cookieParser());
  app.use(express.json());
  app.use("/api", (await import("../routes/todo.js")).default);
  server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.on("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
afterAll(() => { server?.close(); fake?.close(); });
beforeEach(() => { log = []; });

const del = (id, user) => fetch(`${base}/api/task/${id}`, {
  method: "DELETE",
  headers: { cookie: `authCookie=${user}; userId=${user}; refreshToken=r; expiresAt=9999999999` },
});
const deletes = () => log.filter((r) => r.method === "DELETE");

it("a group member deletes exactly that task", async () => {
  const r = await del(5, ME);
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({ success: true });
  expect(deletes()).toHaveLength(1);
  expect(deletes()[0]).toMatchObject({ table: "task" });
  expect(deletes()[0].search).toContain("task_id=eq.5");
});

it("someone outside the group is refused and nothing is deleted", async () => {
  expect((await del(5, OUTSIDER)).status).toBe(403);
  expect(deletes()).toHaveLength(0);
});

it("an unknown or invalid task is not a delete", async () => {
  expect((await del(6, ME)).status).toBe(404);
  expect((await del("abc", ME)).status).toBe(400);
  expect(deletes()).toHaveLength(0);
});
