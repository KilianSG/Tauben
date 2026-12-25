import type { ShiftRecord } from "@/domain/operations";
import type { HandoverRecord } from "@/lib/initial-data";

export type HandoverTimelineItem = {
  shift: ShiftRecord;
  note: HandoverRecord;
  previous?: HandoverRecord;
};

export function buildHandoverTimeline(
  handovers: HandoverRecord[],
  shifts: ShiftRecord[],
): HandoverTimelineItem[] {
  const shiftById = new Map(shifts.map((shift) => [shift.id, shift]));
  const ordered = [...handovers].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt),
  );
  return ordered.flatMap((note, index) => {
    const shift = shiftById.get(note.shiftId);
    return shift ? [{ shift, note, previous: ordered[index - 1] }] : [];
  });
}
