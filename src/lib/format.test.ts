import { describe, expect, it } from "vitest";
import {
  formatDate,
  formatDateTime,
  formatShortDate,
  formatTime,
} from "./format";

describe("date formatting", () => {
  it("uses dd/mm/yyyy for calendar dates", () => {
    expect(formatShortDate("2026-12-25")).toBe("25/12/2026");
    expect(formatDate("2026-12-25")).toMatch(/25\/12\/2026$/);
  });

  it("uses dd/mm/yyyy for timestamps and a 24-hour clock", () => {
    const value = new Date(2026, 11, 25, 9, 5);
    expect(formatDateTime(value)).toBe("25/12/2026 09:05");
    expect(formatTime(value)).toBe("09:05");
  });
});
