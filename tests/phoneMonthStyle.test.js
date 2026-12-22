import { describe, it, expect } from "vitest";
import { parsePhoneMonthStyle, PHONE_MONTH_KEY, PHONE_MONTH_STYLES } from "../client/src/lib/phoneMonthStyle.ts";

describe("phone month style", () => {
  it("shows titles on one line unless something else was chosen", () => {
    expect(parsePhoneMonthStyle(null)).toBe("one-line");
    expect(parsePhoneMonthStyle("nonsense")).toBe("one-line");
  });
  it("accepts every offered choice", () => {
    expect(PHONE_MONTH_STYLES.map((s) => s.value)).toEqual(["one-line", "two-lines", "dots"]);
    for (const { value } of PHONE_MONTH_STYLES) expect(parsePhoneMonthStyle(value)).toBe(value);
  });
  it("ignores the layout saved by the old Dots switch", () => {
    expect(PHONE_MONTH_KEY).not.toBe("eventli.mobileMonthLayout");
    expect(parsePhoneMonthStyle("compact")).toBe("one-line");
  });
});
