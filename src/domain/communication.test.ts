import { describe, expect, it } from "vitest";
import { buildHandoverTimeline } from "./communication";
import type { ShiftRecord } from "./operations";
import type { HandoverRecord } from "@/lib/initial-data";

const shifts: ShiftRecord[] = [
  {
    id: "shift-1",
    date: "2026-12-23",
    typeName: "Morgen",
    startsAt: "07:00",
    endsAt: "11:00",
    minimumStaff: 2,
    assignments: [],
  },
  {
    id: "shift-2",
    date: "2026-12-24",
    typeName: "Abend",
    startsAt: "18:00",
    endsAt: "20:00",
    minimumStaff: 1,
    assignments: [],
  },
];

const note = (
  id: string,
  shiftId: string,
  createdAt: string,
): HandoverRecord => ({
  id,
  shiftId,
  authorId: "user-1",
  author: "Mira",
  text: id,
  createdAt,
});

describe("handover timeline", () => {
  it("orders all messages chronologically and links each predecessor", () => {
    const timeline = buildHandoverTimeline(
      [
        note("older-later", "shift-1", "2026-12-23T10:00:00.000Z"),
        note("newest", "shift-2", "2026-12-24T19:00:00.000Z"),
        note("older-first", "shift-1", "2026-12-23T08:00:00.000Z"),
      ],
      shifts,
    );

    expect(timeline.map((item) => item.note.id)).toEqual([
      "older-first",
      "older-later",
      "newest",
    ]);
    expect(timeline.map((item) => item.shift.id)).toEqual([
      "shift-1",
      "shift-1",
      "shift-2",
    ]);
    expect(timeline[0].previous).toBeUndefined();
    expect(timeline[1].previous?.id).toBe("older-first");
    expect(timeline[2].previous?.id).toBe("older-later");
  });

  it("omits messages for shifts outside the loaded workspace", () => {
    expect(
      buildHandoverTimeline(
        [note("hidden", "unknown-shift", "2026-12-25T08:00:00.000Z")],
        shifts,
      ),
    ).toEqual([]);
  });
});
