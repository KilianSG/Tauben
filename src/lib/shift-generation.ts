import "server-only";
import { generateCareTaskOccurrences } from "@/domain/care-tasks";
import { generateShiftInstances, instantiateTaskTemplates, needsShiftHorizonExtension } from "@/domain/scheduling";
import { prisma } from "@/lib/db";
import { todayKey } from "@/lib/format";

export async function generateShiftRange(startDate: string, dayCount: number, actorId?: string) {
    const shiftTypes = await prisma.shiftType.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } });
    const generatedShifts = generateShiftInstances(startDate, dayCount, shiftTypes);
    if (!generatedShifts.length) return { created: 0 };

    const endDate = generatedShifts[generatedShifts.length - 1].date;
    const shiftTypeIds = [...new Set(generatedShifts.map((shift) => shift.id))];
    const templates = await prisma.taskTemplate.findMany({
        where: { active: true, shiftTypes: { some: { id: { in: shiftTypeIds } } } },
        include: { shiftTypes: { select: { id: true } } },
    });
    const careCases = await prisma.careCase.findMany({
        where: {
            status: "ACTIVE",
            startsOn: { lte: new Date(`${endDate}T00:00:00.000Z`) },
            OR: [{ plannedEndOn: null }, { plannedEndOn: { gte: new Date(`${startDate}T00:00:00.000Z`) } }],
        },
        include: { pigeon: true, rules: { where: { active: true } } },
    });

    const taskData: {
        id: string; title: string; description?: string; kind: "STANDARD" | "CARE"; priority: "LOW" | "NORMAL" | "HIGH" | "URGENT";
        status: "OPEN"; shiftId: string; sourceShiftId: string; templateId?: string; careCaseId?: string; pigeonId?: string; careTaskRuleId?: string;
    }[] = [];
    const templateDefinitions = templates.map((template) => ({
        id: template.id,
        title: template.title,
        description: template.description ?? undefined,
        priority: template.priority,
        active: template.active,
        shiftTypeIds: template.shiftTypes.map((type) => type.id),
        weekdays: template.weekdays,
    }));
    const careDefinitions = careCases.map((careCase) => ({
        id: careCase.id,
        pigeonId: careCase.pigeonId,
        pigeonName: careCase.pigeon.name,
        status: careCase.status,
        plannedEndDate: careCase.plannedEndOn?.toISOString().slice(0, 10),
        rules: careCase.rules.map((rule) => ({
            id: rule.id,
            title: rule.title,
            description: rule.description ?? undefined,
            shiftTypeId: rule.shiftTypeId,
            startDate: rule.startDate.toISOString().slice(0, 10),
            endDate: rule.endDate?.toISOString().slice(0, 10),
            active: rule.active,
        })),
    }));

    for (const shift of generatedShifts) {
        taskData.push(...instantiateTaskTemplates(shift, templateDefinitions));
        const careTasks = generateCareTaskOccurrences({ id: shift.shiftId, date: shift.date, shiftTypeId: shift.id }, careDefinitions);
        taskData.push(...careTasks.map((occurrence) => ({
            id: occurrence.id,
            title: occurrence.title,
            description: occurrence.description,
            kind: occurrence.kind,
            priority: occurrence.priority,
            status: occurrence.status,
            shiftId: occurrence.shiftId,
            sourceShiftId: occurrence.sourceShiftId,
            careCaseId: occurrence.careCaseId,
            pigeonId: occurrence.pigeonId,
            careTaskRuleId: occurrence.careTaskRuleId,
        })));
    }

    await prisma.$transaction(async (transaction) => {
        await transaction.shift.createMany({
            data: generatedShifts.map((shift) => ({
                id: shift.shiftId,
                date: new Date(`${shift.date}T00:00:00.000Z`),
                shiftTypeId: shift.id,
                typeNameSnapshot: shift.name,
                startsAtSnapshot: shift.startsAt,
                endsAtSnapshot: shift.endsAt,
                minimumStaffSnapshot: shift.minimumStaff,
            })),
            skipDuplicates: true,
        });
        await transaction.taskOccurrence.createMany({ data: taskData, skipDuplicates: true });
        if (actorId) {
            await transaction.auditLog.create({
                data: {
                    actorId,
                    action: "SHIFTS_GENERATED",
                    entityType: "Shift",
                    entityId: `${startDate}:${endDate}`,
                    metadata: { count: generatedShifts.length },
                },
            });
        }
    });
    return { created: generatedShifts.length, through: endDate };
}

/** Extend the idempotent schedule before it gets too short for the 15-day planner. */
export async function ensureShiftHorizon(actorId: string) {
    const now = new Date();
    const today = todayKey(now);
    const latest = await prisma.shift.findFirst({ orderBy: { date: "desc" }, select: { date: true } });
    if (!needsShiftHorizonExtension(latest?.date.toISOString().slice(0, 10) ?? null, today, 21)) return { created: 0 };
    return generateShiftRange(today, 60, actorId);
}
