export interface CareShift {
    id: string;
    date: string;
    shiftTypeId: string;
}

export interface CareTaskRuleDefinition {
    id: string;
    title: string;
    description?: string;
    shiftTypeId: string;
    startDate: string;
    endDate?: string;
    active: boolean;
}

export interface CareCaseDefinition {
    id: string;
    pigeonId: string;
    pigeonName: string;
    status: "ACTIVE" | "ENDED";
    plannedEndDate?: string;
    rules: CareTaskRuleDefinition[];
}

export interface CareTaskSnapshot {
    id: string;
    title: string;
    description?: string;
    kind: "CARE";
    priority: "HIGH";
    status: "OPEN";
    shiftId: string;
    sourceShiftId: string;
    careCaseId: string;
    pigeonId: string;
    pigeonName: string;
    ruleId: string;
    careTaskRuleId: string;
}

export function generateCareTaskOccurrences(shift: CareShift, careCases: CareCaseDefinition[]): CareTaskSnapshot[] {
    return careCases.flatMap((careCase) => {
        if (careCase.status !== "ACTIVE" || careCase.plannedEndDate && shift.date > careCase.plannedEndDate) return [];
        return careCase.rules
            .filter((rule) => rule.active && rule.shiftTypeId === shift.shiftTypeId && shift.date >= rule.startDate && (!rule.endDate || shift.date <= rule.endDate))
            .map((rule) => ({
                id: `${rule.id}:${shift.id}`,
                title: rule.title,
                description: rule.description,
                kind: "CARE" as const,
                priority: "HIGH" as const,
                status: "OPEN" as const,
                shiftId: shift.id,
                sourceShiftId: shift.id,
                careCaseId: careCase.id,
                pigeonId: careCase.pigeonId,
                pigeonName: careCase.pigeonName,
                ruleId: rule.id,
                careTaskRuleId: rule.id,
            }));
    });
}
