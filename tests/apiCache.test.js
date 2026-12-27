import { it, expect, afterEach, vi } from "vitest";
import fs from "node:fs";
import { API_CACHE, clearApiCache } from "../client/src/lib/apiCache.ts";

afterEach(() => vi.unstubAllGlobals());

it("deletes the service worker's API cache", async () => {
  const del = vi.fn().mockResolvedValue(true);
  vi.stubGlobal("caches", { delete: del });
  await clearApiCache();
  expect(del.mock.calls).toEqual([[API_CACHE]]);
});

it("never throws when caches are missing or fail", async () => {
  vi.stubGlobal("caches", undefined);
  await clearApiCache();
  vi.stubGlobal("caches", { delete: vi.fn().mockRejectedValue(new Error("x")) });
  await clearApiCache();
});

it("the service worker uses that same cache name", () => {
  expect(fs.readFileSync("client/src/sw.ts", "utf8")).toMatch(/cacheName: API_CACHE/);
});
