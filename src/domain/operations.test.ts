import { describe, expect, it } from "vitest";
import {
    canManageSettings,
    canSelfAssign,
    isShiftAvailableForSelfAssignment,
    getCarryOverInfo,
    getCurrentOrNextShift,
    getOverdueTasks,
    getTasksForShift,
    getRelatedOpenTaskIds,
    getUniqueOpenTasks,
    getStaffingStatus,
    type ShiftRecord,
    type TaskRecord,
} from "./operations";

const shifts: ShiftRecord[] = Array.from({ length: 6 }, (_, index) => ({
    id: `shift-${index}`,
    date: `2026-09-${String(28 + Math.floor(index / 3)).padStart(2, "0")}`,
    typeName: ["Morgen", "Nachmittag", "Abend"][index % 3],
    startsAt: "08:00",
    endsAt: "12:00",
    minimumStaff: 2,
    assignments: index === 0 ? [{ userId: "u1", name: "Mira" }] : [],
}));

const task: TaskRecord = {
    id: "task-1",
    title: "Wasser wechseln",
    kind: "STANDARD",
    priority: "NORMAL",
    status: "OPEN",
    shiftId: "shift-0",
    sourceShiftId: "shift-0",
};

describe("staffing status", () => {
    it("distinguishes empty, understaffed and covered shifts", () => {
        expect(getStaffingStatus(shifts[1])).toBe("EMPTY");
        expect(getStaffingStatus(shifts[0])).toBe("UNDERSTAFFED");
        expect(getStaffingStatus({ ...shifts[0], assignments: [{ userId: "1", name: "A" }, { userId: "2", name: "B" }] })).toBe("COVERED");
    });
});

describe("carry-over visibility", () => {
    it("highlights the same logical task across the next three shifts", () => {
        expect(getCarryOverInfo(task, shifts, "shift-1")?.label).toBe("Offen aus vorheriger Schicht");
        expect(getCarryOverInfo(task, shifts, "shift-3")?.isCritical).toBe(false);
    });

    it("keeps a task visible and critical after three shifts", () => {
        const info = getCarryOverInfo(task, shifts, "shift-4");
        expect(info?.isCritical).toBe(true);
        expect(info?.label).toBe("Überfällig · kritisch");
    });

    it("does not return carry-over information for resolved tasks", () => {
        expect(getCarryOverInfo({ ...task, status: "DONE" }, shifts, "shift-1")).toBeNull();
    });

    it("shows regular tasks only on their assigned shift", () => {
        expect(getTasksForShift([task], shifts, "shift-0")).toHaveLength(1);
        expect(getTasksForShift([task], shifts, "shift-4")).toEqual([]);
        expect(getTasksForShift([{ ...task, kind: "CARE" }], shifts, "shift-4")).toHaveLength(1);
    });

    it("shows one open entry per regular task template", () => {
        const repeatedTask = { ...task, id: "task-2", shiftId: "shift-1", sourceShiftId: "shift-1", templateId: "template-1" };
        const careTask = { ...repeatedTask, id: "task-care", kind: "CARE" as const, careCaseId: "care-1" };
        const unique = getUniqueOpenTasks([{ ...task, templateId: "template-1" }, repeatedTask, careTask], shifts, "shift-1");
        expect(unique.map((entry) => entry.id)).toEqual(["task-2", "task-care"]);
        expect(unique[0].sourceShiftId).toBe("shift-0");
    });

    it("closes all open regular occurrences belonging to the displayed template", () => {
        const repeatedTask = { ...task, id: "task-2", templateId: "template-1" };
        const resolvedTask = { ...repeatedTask, id: "task-3", status: "DONE" as const };
        expect(getRelatedOpenTaskIds([
            { ...task, templateId: "template-1" },
            { ...repeatedTask, shiftId: "shift-1" },
            { ...resolvedTask, shiftId: "shift-2" },
        ], shifts, "task-2")).toEqual(["task-1", "task-2"]);
    });

    it("selects only urgent or critically overdue tasks for bulk closure", () => {
        const carryTask = { ...task, id: "carry" };
        const urgentTask = { ...task, id: "urgent", sourceShiftId: "shift-4", shiftId: "shift-4", priority: "URGENT" as const };
        const resolvedTask = { ...task, id: "resolved", status: "DONE" as const };
        expect(getOverdueTasks([carryTask, urgentTask, resolvedTask], shifts, "shift-4").map((item) => item.id)).toEqual(["carry", "urgent"]);
        expect(getOverdueTasks([carryTask], shifts, "shift-3")).toEqual([]);
    });

    it("uses a running, upcoming, or future shift as the carry-over reference", () => {
        expect(getCurrentOrNextShift(shifts, "2026-09-28", "09:00")?.id).toBe("shift-0");
        expect(getCurrentOrNextShift(shifts, "2026-09-28", "13:00")?.id).toBe("shift-3");
        expect(getCurrentOrNextShift(shifts, "2026-09-28", "23:00")?.id).toBe("shift-3");
    });
});

describe("authorization rules", () => {
    it("limits settings to admins", () => {
        expect(canManageSettings("STAFF")).toBe(false);
        expect(canManageSettings("ADMIN")).toBe(true);
    });

    it("prevents duplicate self-assignment and signup to past shifts", () => {
        const nextShift = { ...shifts[1], date: "2026-10-01" };
        expect(canSelfAssign(nextShift, "u1", "2026-09-30")).toBe(true);
        expect(canSelfAssign({ ...nextShift, assignments: [{ userId: "u1", name: "Mira" }] }, "u1", "2026-09-30")).toBe(false);
        expect(canSelfAssign({ ...nextShift, date: "2026-09-29" }, "u1", "2026-09-30")).toBe(false);
        expect(isShiftAvailableForSelfAssignment({ date: "2026-09-30" }, "2026-09-30")).toBe(true);
        expect(isShiftAvailableForSelfAssignment({ date: "2026-09-30" }, "2026-09-29")).toBe(true);
    });
});
