import { getTasksForShift, type ShiftRecord } from "@/domain/operations";
import type { AppState, HandoverRecord } from "@/lib/initial-data";

export function getShiftTasks(state: AppState, shift: ShiftRecord) {
  const ordered = [...state.shifts].sort((a, b) =>
    `${a.date}-${a.startsAt}`.localeCompare(`${b.date}-${b.startsAt}`),
  );
  return getTasksForShift(state.tasks, ordered, shift.id);
}

export function getShiftHandovers(
  state: AppState,
  shift: ShiftRecord,
): HandoverRecord[] {
  const ordered = [...state.shifts].sort((a, b) =>
    `${a.date}-${a.startsAt}`.localeCompare(`${b.date}-${b.startsAt}`),
  );
  const index = ordered.findIndex((entry) => entry.id === shift.id);
  const previousShiftId = index > 0 ? ordered[index - 1].id : undefined;
  return state.handovers.filter(
    (note) => note.shiftId === shift.id || note.shiftId === previousShiftId,
  );
}
