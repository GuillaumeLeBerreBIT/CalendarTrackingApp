import { describe, it, expect } from "vitest";
import { normalizeApiEvent, eventDays, agendaDayKey, eventWindow, expandProposals } from "../client/src/lib/calendarEvents.ts";

const ev = (start, end) => ({ id: "1", title: "t", start, end });

describe("normalizeApiEvent", () => {
  it("marks date-only events all-day and keeps the inclusive end", () => {
    expect(normalizeApiEvent(ev("2026-10-13", "2026-10-13"))).toMatchObject({ allDay: true, end: "2026-10-13" });
  });
  it("marks timed events not all-day", () => {
    expect(normalizeApiEvent(ev("2026-10-13T10:00", "2026-10-13T11:00")).allDay).toBe(false);
  });
});

describe("eventDays", () => {
  it("month boundary", () => {
    expect(eventDays(ev("2026-10-30", "2026-11-02"))).toEqual(["2026-10-30", "2026-10-31", "2026-11-01", "2026-11-02"]);
  });
  it("year boundary", () => {
    expect(eventDays(ev("2026-12-30", "2027-01-02"))).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
  });
  it("leap day", () => {
    expect(eventDays(ev("2028-02-28", "2028-03-01"))).toEqual(["2028-02-28", "2028-02-29", "2028-03-01"]);
  });
  it("no end, and timed same-day", () => {
    expect(eventDays(ev("2026-10-06"))).toEqual(["2026-10-06"]);
    expect(eventDays(ev("2026-10-14T10:00", "2026-10-14T11:00"))).toEqual(["2026-10-14"]);
  });
  it("is capped", () => {
    expect(eventDays(ev("2026-01-01", "2030-01-01"), 10)).toHaveLength(10);
  });
});

describe("agendaDayKey", () => {
  const today = "2026-10-14";
  it("upcoming event goes under its start day", () => {
    expect(agendaDayKey(ev("2026-10-20", "2026-10-22"), today)).toBe("2026-10-20");
  });
  it("event in progress goes under today", () => {
    expect(agendaDayKey(ev("2026-10-12", "2026-10-16"), today)).toBe(today);
  });
  it("finished event is dropped", () => {
    expect(agendaDayKey(ev("2026-10-10", "2026-10-13"), today)).toBeNull();
  });
});

describe("eventWindow", () => {
  it("covers the visible month grid and the agenda's year ahead", () => {
    expect(eventWindow(new Date(2026, 9, 1), new Date(2026, 9, 14))).toEqual({ from: "2026-09-24", to: "2027-10-14" });
  });
  it("a month far in the future reaches its own end", () => {
    expect(eventWindow(new Date(2028, 1, 1), new Date(2026, 9, 14))).toEqual({ from: "2026-10-14", to: "2028-03-14" });
  });
  it("a past month starts there", () => {
    expect(eventWindow(new Date(2025, 0, 1), new Date(2026, 9, 14)).from).toBe("2024-12-25");
  });
});

describe("expandProposals", () => {
  const poll = {
    id: 5, title: "Ski", start: "2027-01-08", end: "2027-01-08", allDay: true,
    extendedProps: { status: "tentative", dateOptions: [
      { optionId: 1, startDate: "2027-01-08", endDate: "2027-01-10", startTime: null, endTime: null },
      { optionId: 2, startDate: "2027-01-15", endDate: null, startTime: "18:00", endTime: "20:00" },
    ] },
  };
  it("shows an open vote on every proposed date, pointing back at the event", () => {
    const [a, b] = expandProposals([poll]);
    expect(a).toMatchObject({ start: "2027-01-08", end: "2027-01-10", allDay: true, extendedProps: { proposalOf: 5 } });
    expect(b).toMatchObject({ start: "2027-01-15T18:00", end: "2027-01-15T20:00", allDay: false });
    expect(a.id).not.toBe(b.id);
  });
  it("leaves other events, and votes without dates, untouched", () => {
    const normal = ev("2026-12-22", "2026-12-22");
    const empty = { ...poll, extendedProps: { status: "tentative", dateOptions: [] } };
    expect(expandProposals([normal, empty])).toEqual([normal, empty]);
  });
});
