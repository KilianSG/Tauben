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
  return state.handovers
    .filter((note) => note.shiftId === shift.id)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
