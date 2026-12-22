import { describe, it, expect } from "vitest";
import { applyVote, bestOption, answeredCount, needsMyVote } from "../client/src/lib/dateVotes.ts";

const vote = (userId, availability) => ({ userId, username: userId, availability });
const opt = (optionId, votes = []) => ({
  optionId, startDate: "2027-01-08", position: optionId, votes,
  yesCount: votes.filter((v) => v.availability === "yes").length,
  maybeCount: votes.filter((v) => v.availability === "maybe").length,
  noCount: votes.filter((v) => v.availability === "no").length,
  voteCount: votes.filter((v) => v.availability === "yes").length,
});

describe("applyVote", () => {
  it("adds my first answer and leaves the other dates alone", () => {
    const { options, myVotes } = applyVote([opt(1, [vote("a", "yes")]), opt(2)], {}, 1, "yes", "me");
    expect(options[0]).toMatchObject({ yesCount: 2, maybeCount: 0, noCount: 0, voteCount: 2 });
    expect(options[1].yesCount).toBe(0);
    expect(myVotes).toEqual({ 1: "yes" });
  });
  it("replaces my earlier answer instead of counting me twice", () => {
    const { options } = applyVote([opt(1, [vote("me", "yes")])], { 1: "yes" }, 1, "no", "me");
    expect(options[0]).toMatchObject({ yesCount: 0, noCount: 1 });
  });
  it("clear takes my answer back", () => {
    const { options, myVotes } = applyVote([opt(1, [vote("me", "maybe")])], { 1: "maybe" }, 1, "clear", "me");
    expect(options[0]).toMatchObject({ maybeCount: 0, votes: [] });
    expect(myVotes).toEqual({});
  });
});

describe("bestOption", () => {
  it("is the date with most yes, then most maybe", () => {
    expect(bestOption([opt(1, [vote("a", "yes")]), opt(2, [vote("a", "yes"), vote("b", "maybe")])])).toBe(2);
  });
  it("is null while nobody said yes", () => {
    expect(bestOption([opt(1, [vote("a", "maybe")]), opt(2)])).toBeNull();
  });
  it("is null when two dates are exactly level", () => {
    expect(bestOption([opt(1, [vote("a", "yes")]), opt(2, [vote("b", "yes")])])).toBeNull();
  });
});

describe("needsMyVote", () => {
  const ev = (status, options, myVotes) => ({ id: "1", title: "Ski", start: "2027-01-08", extendedProps: { status, dateOptions: options, myVotes } });
  it("is true until every date is answered", () => {
    expect(needsMyVote(ev("tentative", [opt(1), opt(2)], { 1: "yes" }))).toBe(true);
    expect(needsMyVote(ev("tentative", [opt(1), opt(2)], { 1: "yes", 2: "no" }))).toBe(false);
  });
  it("ignores confirmed events and polls without dates", () => {
    expect(needsMyVote(ev("confirmed", [opt(1)], {}))).toBe(false);
    expect(needsMyVote(ev("tentative", [], {}))).toBe(false);
  });
  it("counts answers only for dates that still exist", () => {
    expect(answeredCount([opt(1)], { 1: "yes", 99: "yes" })).toBe(1);
  });
});
