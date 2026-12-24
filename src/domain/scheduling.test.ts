import { describe, expect, it } from "vitest";
import { generateCareTaskOccurrences } from "./care-tasks";
import { generateShiftInstances, instantiateTaskTemplates, needsShiftHorizonExtension } from "./scheduling";

const types = [
    { id: "evening", name: "Abend", startsAt: "18:00", endsAt: "20:00", sortOrder: 2, minimumStaff: 1, active: true },
    { id: "morning", name: "Morgen", startsAt: "07:00", endsAt: "11:00", sortOrder: 1, minimumStaff: 2, active: true },
    { id: "disabled", name: "Inaktiv", startsAt: "12:00", endsAt: "13:00", sortOrder: 3, minimumStaff: 1, active: false },
];

describe("shift generation", () => {
    it("creates ordered instances from active shift types for every requested day", () => {
        const shifts = generateShiftInstances("2026-09-30", 2, types);
        expect(shifts).toHaveLength(4);
        expect(shifts.map((shift) => `${shift.date}:${shift.id}`)).toEqual([
            "2026-09-30:morning", "2026-09-30:evening", "2026-10-01:morning", "2026-10-01:evening",
        ]);
        expect(shifts[0].shiftId).toBe("2026-09-30-morning");
    });

    it("rejects invalid ranges", () => {
        expect(() => generateShiftInstances("today", 3, types)).toThrow();
        expect(() => generateShiftInstances("2026-09-30", -1, types)).toThrow();
    });

    it("extends an empty or short horizon but leaves a healthy horizon alone", () => {
        expect(needsShiftHorizonExtension(null, "2026-09-30")).toBe(true);
        expect(needsShiftHorizonExtension("2026-10-10", "2026-09-30")).toBe(true);
        expect(needsShiftHorizonExtension("2026-10-21", "2026-09-30")).toBe(false);
    });
});

describe("template snapshots", () => {
    it("instantiates only active templates for matching shift and weekday", () => {
        const shift = { id: "morning", shiftId: "2026-09-30-morning", date: "2026-09-30" };
        const templates = [
            { id: "daily", title: "Wasser wechseln", priority: "NORMAL" as const, active: true, shiftTypeIds: ["morning"], weekdays: [] },
            { id: "monday", title: "Große Reinigung", priority: "LOW" as const, active: true, shiftTypeIds: ["morning"], weekdays: [1] },
            { id: "disabled", title: "Alte Aufgabe", priority: "LOW" as const, active: false, shiftTypeIds: ["morning"], weekdays: [] },
        ];
        expect(instantiateTaskTemplates(shift, templates).map((task) => task.title)).toEqual(["Wasser wechseln"]);
    });

    it("keeps task text as an independent historical snapshot", () => {
        const template = { id: "daily", title: "Wasser wechseln", priority: "NORMAL" as const, active: true, shiftTypeIds: ["morning"], weekdays: [] };
        const occurrence = instantiateTaskTemplates({ id: "morning", shiftId: "s1", date: "2026-09-30" }, [template])[0];
        template.title = "Neue Vorlage";
        expect(occurrence.title).toBe("Wasser wechseln");
    });
});

describe("care-task generation", () => {
    const caseRecord = {
        id: "case-1", pigeonId: "pigeon-1", pigeonName: "Luna", status: "ACTIVE" as const, plannedEndDate: "2026-10-03",
        rules: [{ id: "rule-1", title: "Zustand kontrollieren", shiftTypeId: "morning", startDate: "2026-09-30", active: true }],
    };

    it("creates a care occurrence for the matching active case and shift", () => {
        expect(generateCareTaskOccurrences({ id: "shift-1", date: "2026-10-01", shiftTypeId: "morning" }, [caseRecord])).toMatchObject([
            { title: "Zustand kontrollieren", pigeonName: "Luna", status: "OPEN", sourceShiftId: "shift-1" },
        ]);
    });

    it("stops generating future occurrences after the case or rule ends", () => {
        expect(generateCareTaskOccurrences({ id: "shift-2", date: "2026-10-04", shiftTypeId: "morning" }, [caseRecord])).toEqual([]);
        expect(generateCareTaskOccurrences({ id: "shift-3", date: "2026-10-01", shiftTypeId: "evening" }, [caseRecord])).toEqual([]);
        expect(generateCareTaskOccurrences({ id: "shift-4", date: "2026-10-01", shiftTypeId: "morning" }, [{ ...caseRecord, status: "ENDED" }])).toEqual([]);
    });
});
