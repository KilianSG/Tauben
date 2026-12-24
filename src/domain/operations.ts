export type Role = "ADMIN" | "STAFF";
export type TaskStatus = "OPEN" | "DONE" | "CLOSED";
export type TaskKind = "STANDARD" | "CARE" | "EXTRA";
export type Priority = "LOW" | "NORMAL" | "HIGH" | "URGENT";

export interface ShiftAssignment {
    userId: string;
    name: string;
}

export interface ShiftRecord {
    id: string;
    shiftTypeId?: string;
    date: string;
    typeName: string;
    startsAt: string;
    endsAt: string;
    minimumStaff: number;
    assignments: ShiftAssignment[];
    isCompleted?: boolean;
}

export interface TaskRecord {
    id: string;
    title: string;
    description?: string;
    kind: TaskKind;
    priority: Priority;
    status: TaskStatus;
    shiftId: string;
    sourceShiftId: string;
    templateId?: string;
    pigeon?: string;
    careCaseId?: string;
    completedBy?: string;
    completedAt?: string;
    note?: string;
}

export type StaffingStatus = "EMPTY" | "UNDERSTAFFED" | "COVERED" | "COMPLETED";

export function getStaffingStatus(shift: ShiftRecord): StaffingStatus {
    if (shift.isCompleted) return "COMPLETED";
    if (shift.assignments.length === 0) return "EMPTY";
    if (shift.assignments.length < shift.minimumStaff) return "UNDERSTAFFED";
    return "COVERED";
}

export interface CarryOverInfo {
    sourceShift: ShiftRecord;
    shiftsOpen: number;
    isCritical: boolean;
    label: string;
}

/** Tasks remain one occurrence; this computes only how prominently to show it. */
export function getCarryOverInfo(
    task: TaskRecord,
    orderedShifts: ShiftRecord[],
    currentShiftId: string,
): CarryOverInfo | null {
    if (task.status !== "OPEN") return null;

    const sourceIndex = orderedShifts.findIndex((shift) => shift.id === task.sourceShiftId);
    const currentIndex = orderedShifts.findIndex((shift) => shift.id === currentShiftId);
    if (sourceIndex < 0 || currentIndex < sourceIndex) return null;

    const sourceShift = orderedShifts[sourceIndex];
    const shiftsOpen = currentIndex - sourceIndex;
    if (shiftsOpen === 0) return null;

    return {
        sourceShift,
        shiftsOpen,
        isCritical: shiftsOpen > 3,
        label: shiftsOpen > 3 ? "Überfällig · kritisch" : "Offen aus vorheriger Schicht",
    };
}

export function getOpenTasks(tasks: TaskRecord[]): TaskRecord[] {
    return tasks.filter((task) => task.status === "OPEN");
}

export function getUniqueOpenTasks(
    tasks: TaskRecord[],
    shifts: ShiftRecord[],
    currentShiftId: string,
): TaskRecord[] {
    const shiftIndex = new Map(shifts.map((shift, index) => [shift.id, index]));
    const cutoff = shiftIndex.get(currentShiftId);
    if (cutoff === undefined) return [];
    const visible = getOpenTasks(tasks)
        .filter((task) => (shiftIndex.get(task.shiftId) ?? Number.MAX_SAFE_INTEGER) <= cutoff)
        .sort((a, b) => (shiftIndex.get(a.shiftId) ?? 0) - (shiftIndex.get(b.shiftId) ?? 0));
    const regularGroups = new Map<string, TaskRecord[]>();
    const otherTasks: TaskRecord[] = [];
    for (const task of visible) {
        if (task.kind !== "STANDARD") {
            otherTasks.push(task);
            continue;
        }
        const key = task.templateId ?? `${task.title}\u0000${task.description ?? ""}`;
        regularGroups.set(key, [...(regularGroups.get(key) ?? []), task]);
    }
    const regularTasks = [...regularGroups.values()].map((group) => {
        const latest = group[group.length - 1];
        return { ...latest, sourceShiftId: group[0].sourceShiftId };
    });
    return [...regularTasks, ...otherTasks].sort(
        (a, b) => (shiftIndex.get(a.shiftId) ?? 0) - (shiftIndex.get(b.shiftId) ?? 0),
    );
}

export function getRelatedOpenTaskIds(tasks: TaskRecord[], shifts: ShiftRecord[], taskId: string): string[] {
    const target = tasks.find((task) => task.id === taskId);
    if (!target || target.status !== "OPEN") return [];
    if (target.kind !== "STANDARD" || !target.templateId) return [target.id];
    const shiftIndex = new Map(shifts.map((shift, index) => [shift.id, index]));
    const targetIndex = shiftIndex.get(target.shiftId);
    if (targetIndex === undefined) return [target.id];
    return getOpenTasks(tasks)
        .filter((task) =>
            task.kind === "STANDARD"
            && task.templateId === target.templateId
            && (shiftIndex.get(task.shiftId) ?? Number.MAX_SAFE_INTEGER) <= targetIndex
        )
        .map((task) => task.id);
}

export function getTasksForShift(
    tasks: TaskRecord[],
    shifts: ShiftRecord[],
    shiftId: string,
): { task: TaskRecord; carry: CarryOverInfo | null }[] {
    return tasks
        .filter((task) => task.status === "OPEN" || task.status === "DONE")
        .map((task) => ({ task, carry: getCarryOverInfo(task, shifts, shiftId) }))
        .filter(({ task, carry }) => task.shiftId === shiftId || task.status === "OPEN" && task.kind !== "STANDARD" && carry !== null);
}

export function getCurrentOrNextShift(
    shifts: ShiftRecord[],
    today: string,
    currentTime: string,
): ShiftRecord | undefined {
    const todayShifts = shifts.filter((shift) => shift.date === today);
    return todayShifts.find((shift) => shift.startsAt <= currentTime && currentTime < shift.endsAt)
        ?? todayShifts.find((shift) => shift.startsAt > currentTime)
        ?? shifts.find((shift) => shift.date > today);
}

export function getOverdueTasks(
    tasks: TaskRecord[],
    shifts: ShiftRecord[],
    currentShiftId: string,
): TaskRecord[] {
    return tasks.filter((task) => {
        const carry = getCarryOverInfo(task, shifts, currentShiftId);
        return task.status === "OPEN" && (task.priority === "URGENT" || carry?.isCritical === true);
    });
}

export function canManageSettings(role: Role): boolean {
    return role === "ADMIN";
}

export function canSelfAssign(
    shift: ShiftRecord,
    userId: string,
    today: string,
): boolean {
    return isShiftAvailableForSelfAssignment(shift, today) && !shift.assignments.some((entry) => entry.userId === userId);
}

export function isShiftAvailableForSelfAssignment(shift: Pick<ShiftRecord, "date">, today: string): boolean {
    return shift.date >= today;
}
