import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import http from "http";
import { isAllowedPushEndpoint, PUSH_TIMEOUT_MS } from "../utils/pushEndpoint.js";

const ME = "00000000-0000-4000-8000-0000000000aa";
const GOOD = "https://fcm.googleapis.com/fcm/send/abc";

describe("isAllowedPushEndpoint", () => {
  it.each([
    GOOD,
    "https://web.push.apple.com/QABC",
    "https://updates.push.services.mozilla.com/wpush/v2/x",
    "https://db5p.notify.windows.com/w/?token=x",
    "https://FCM.googleapis.com:443/fcm/send/abc",
  ])("accepts %s", (url) => expect(isAllowedPushEndpoint(url)).toBe(true));

  it.each([
    "https://localhost/x",
    "https://10.0.0.5/x",
    "https://[::1]/x",
    "https://vault.example.test/api",
    "http://fcm.googleapis.com/x",
    "https://fcm.googleapis.com:8443/x",
    "https://fcm.googleapis.com.evil.test/x",
    "https://evil-fcm.googleapis.com/x",
    "https://evilpush.apple.com/x",
    "https://notify.windows.com.evil.test/x",
    "https://evil.test/#fcm.googleapis.com",
    "https://evil.test\\@fcm.googleapis.com/x",
    "https://user:pw@fcm.googleapis.com/x",
    "file:///etc/passwd",
    "nonsense",
    "",
    null,
    undefined,
    { href: GOOD },
    [GOOD],
    `https://fcm.googleapis.com/${"a".repeat(2100)}`,
  ])("rejects %s", (url) => expect(isAllowedPushEndpoint(url)).toBe(false));
});

describe("push routes and delivery", () => {
  let fake, server, base, notifyUsers, webpush;
  let stored = [];
  let subs = [];

  beforeAll(async () => {
    fake = http.createServer((req, res) => {
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", () => {
        res.setHeader("content-type", "application/json");
        const { pathname } = new URL(req.url, "http://x");
        if (pathname === "/auth/v1/user") return res.end(JSON.stringify({ id: ME }));
        if (pathname.endsWith("/push_subscriptions")) {
          if (req.method === "POST") { stored.push(JSON.parse(raw)); res.statusCode = 201; return res.end(); }
          return res.end(JSON.stringify(subs));
        }
        res.end("[]");
      });
    }).listen(0, "127.0.0.1");
    await new Promise((r) => fake.on("listening", r));
    webpush = (await import("web-push")).default;
    const vapid = webpush.generateVAPIDKeys();
    Object.assign(process.env, {
      SUPABASE_URL: `http://127.0.0.1:${fake.address().port}`,
      SUPABASE_ANON_KEY: "test-anon",
      SUPABASE_SECRET_KEY: "test-secret",
      VAPID_PUBLIC_KEY: vapid.publicKey,
      VAPID_PRIVATE_KEY: vapid.privateKey,
    });
    const express = (await import("express")).default;
    const cookieParser = (await import("cookie-parser")).default;
    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use("/api", (await import("../routes/notifications.js")).default);
    ({ notifyUsers } = await import("../utils/notifications.js"));
    server = app.listen(0, "127.0.0.1");
    await new Promise((r) => server.on("listening", r));
    base = `http://127.0.0.1:${server.address().port}`;
  });
  afterAll(() => { server?.close(); fake?.close(); });
  beforeEach(() => { stored = []; subs = []; vi.restoreAllMocks(); });

  const subscribe = (endpoint) => fetch(`${base}/api/push/subscribe`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: "authCookie=x" },
    body: JSON.stringify({ endpoint, keys: { p256dh: "p", auth: "a" } }),
  });

  it("does not store an address that is not a push service", async () => {
    expect((await subscribe("https://vault.example.test/api")).status).toBe(400);
    expect(stored).toHaveLength(0);
  });

  it("still stores a real push subscription", async () => {
    expect((await subscribe(GOOD)).status).toBe(200);
    expect(stored).toHaveLength(1);
  });

  it("skips bad addresses that are already stored, and sends with a timeout", async () => {
    const send = vi.spyOn(webpush, "sendNotification").mockResolvedValue({});
    subs = [
      { user_id: ME, endpoint: "https://vault.example.test/api", p256dh: "p", auth: "a" },
      { user_id: ME, endpoint: GOOD, p256dh: "p", auth: "a" },
    ];
    await notifyUsers(null, [ME], "event_comment", { title: "t" });
    expect(send.mock.calls.map((c) => c[0].endpoint)).toEqual([GOOD]);
    expect(send.mock.calls[0][2].timeout).toBe(PUSH_TIMEOUT_MS);
  });
});
