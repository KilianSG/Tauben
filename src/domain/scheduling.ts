export interface ShiftTypeDefinition {
    id: string;
    name: string;
    startsAt: string;
    endsAt: string;
    sortOrder: number;
    minimumStaff: number;
    active: boolean;
}

export interface ShiftDefinition extends ShiftTypeDefinition {
    date: string;
    shiftId: string;
}

export interface TaskTemplateDefinition {
    id: string;
    title: string;
    description?: string;
    priority: "LOW" | "NORMAL" | "HIGH" | "URGENT";
    active: boolean;
    shiftTypeIds: string[];
    weekdays: number[];
}

export interface TaskSnapshot {
    id: string;
    title: string;
    description?: string;
    kind: "STANDARD";
    priority: TaskTemplateDefinition["priority"];
    status: "OPEN";
    shiftId: string;
    sourceShiftId: string;
    templateId: string;
}

export function needsShiftHorizonExtension(latestDate: string | null, today: string, minimumDaysRemaining = 21): boolean {
    if (!latestDate) return true;
    const [year, month, day] = today.split("-").map(Number);
    const threshold = new Date(Date.UTC(year, month - 1, day + minimumDaysRemaining));
    const thresholdKey = `${threshold.getUTCFullYear()}-${String(threshold.getUTCMonth() + 1).padStart(2, "0")}-${String(threshold.getUTCDate()).padStart(2, "0")}`;
    return latestDate < thresholdKey;
}

export function generateShiftInstances(
    startDate: string,
    dayCount: number,
    shiftTypes: ShiftTypeDefinition[],
): ShiftDefinition[] {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !Number.isInteger(dayCount) || dayCount < 0) {
        throw new Error("Ungültiger Zeitraum für die Schichtgenerierung.");
    }
    const activeTypes = shiftTypes.filter((type) => type.active).sort((a, b) => a.sortOrder - b.sortOrder);
    const [year, month, day] = startDate.split("-").map(Number);
    const result: ShiftDefinition[] = [];
    for (let offset = 0; offset < dayCount; offset += 1) {
        const date = new Date(year, month - 1, day + offset);
        const dateKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
        for (const type of activeTypes) {
            result.push({ ...type, date: dateKey, shiftId: `${dateKey}-${type.id}` });
        }
    }
    return result;
}

export function instantiateTaskTemplates(
    shift: Pick<ShiftDefinition, "date" | "shiftId" | "id">,
    templates: TaskTemplateDefinition[],
): TaskSnapshot[] {
    const weekday = new Date(`${shift.date}T12:00:00`).getDay();
    return templates
        .filter((template) => template.active && template.shiftTypeIds.includes(shift.id) && (!template.weekdays.length || template.weekdays.includes(weekday)))
        .map((template) => ({
            id: `${template.id}:${shift.shiftId}`,
            title: template.title,
            description: template.description,
            kind: "STANDARD",
            priority: template.priority,
            status: "OPEN",
            shiftId: shift.shiftId,
            sourceShiftId: shift.shiftId,
            templateId: template.id,
        }));
}
