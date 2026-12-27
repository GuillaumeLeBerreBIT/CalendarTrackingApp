import { it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import http from "http";
import { todayIn, EVENT_TZ } from "../utils/wallClock.js";

// The daily digest against a local stand-in for PostgREST and Resend.
const ME = "00000000-0000-4000-8000-0000000000aa";
const OTHER = "00000000-0000-4000-8000-0000000000bb";
const EVIL = '<a href="https://evil.test">Verify "now" & \'here\'</a>';

let fake, sendDigestForUser, mails, events, username;

const event = (title, over = {}) => ({
  event_id: 1, event_title: title, all_day: true, start_time: null, start_date: todayIn(EVENT_TZ),
  groups_id: null, groups: null, created_by: ME, profiles_events: [{ user_id: ME, rsvp_status: "going" }], ...over,
});

beforeAll(async () => {
  fake = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      res.setHeader("content-type", "application/json");
      const url = new URL(req.url, "http://x");
      if (url.pathname === "/emails") { mails.push(JSON.parse(raw)); return res.end('{"id":"1"}'); }
      const table = url.pathname.split("/").pop();
      if (table === "profiles") return res.end(JSON.stringify({ username, email: "me@x.test", email_digest_enabled: true }));
      if (table === "events") return res.end(JSON.stringify(events));
      if (table === "profiles_groups") return res.end(JSON.stringify([{ groups_id: 7 }]));
      if (table === "task_list") return res.end(JSON.stringify([{ task_list_id: 3, task_list_title: EVIL }]));
      if (table === "task") return res.end(JSON.stringify([{ task_list_id: 3 }]));
      res.end("[]");
    });
  }).listen(0, "127.0.0.1");
  await new Promise((r) => fake.on("listening", r));
  const url = `http://127.0.0.1:${fake.address().port}`;
  Object.assign(process.env, {
    SUPABASE_URL: url, SUPABASE_ANON_KEY: "a", SUPABASE_SECRET_KEY: "s", RESEND_BASE_URL: url, RESEND_API_KEY: "re_x",
  });
  ({ sendDigestForUser } = await import("../routes/email.js"));
});
afterAll(() => fake?.close());
beforeEach(() => { mails = []; events = []; username = "Me"; });

const digest = async () => { await sendDigestForUser(ME); return mails[0]; };

it("escapes every piece of user text in the HTML", async () => {
  username = EVIL;
  events = [event(EVIL, { groups_id: 7, groups: { groups_title: EVIL } })];
  const { html } = await digest();
  expect(html).not.toContain("<a ");
  // name + (title + group) in both event sections + task list
  expect(html.split("&lt;a href=&quot;https://evil.test&quot;&gt;Verify &quot;now&quot; &amp; &#39;here&#39;&lt;/a&gt;")).toHaveLength(7);
});

it("leaves ordinary text readable", async () => {
  events = [event("Déjeuner 🎉")];
  expect((await digest()).html).toContain("Déjeuner 🎉");
});

it("keeps a title on one line in the text version", async () => {
  events = [event("Lunch\n\nYOUR ACCOUNT IS LOCKED")];
  expect((await digest()).text).toContain("Lunch YOUR ACCOUNT IS LOCKED");
});

it("leaves out invitations from others that were not accepted", async () => {
  const rsvp = (rsvp_status) => ({ created_by: OTHER, profiles_events: [{ user_id: ME, rsvp_status }] });
  events = [
    event("PendingInvite", rsvp("pending")), event("DeclinedInvite", rsvp("no")),
    event("GoingInvite", rsvp("going")), event("MaybeInvite", rsvp("maybe")),
    event("OwnEvent", { profiles_events: [{ user_id: ME, rsvp_status: "pending" }] }),
  ];
  const { text } = await digest();
  expect(text).not.toMatch(/PendingInvite|DeclinedInvite/);
  for (const t of ["GoingInvite", "MaybeInvite", "OwnEvent"]) expect(text).toContain(t);
});

it("includes events of the user's groups before they reply, but not of groups they left", async () => {
  const pending = { created_by: OTHER, profiles_events: [{ user_id: ME, rsvp_status: "pending" }] };
  events = [event("MyGroupEvent", { ...pending, groups_id: 7 }), event("OldGroupEvent", { ...pending, groups_id: 8 })];
  const { text } = await digest();
  expect(text).toContain("MyGroupEvent");
  expect(text).not.toContain("OldGroupEvent");
});
