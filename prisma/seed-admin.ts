import "dotenv/config";
import { hash } from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { generateShiftInstances, instantiateTaskTemplates } from "../src/domain/scheduling";
import { todayKey } from "../src/lib/format";

const { DATABASE_URL, BOOTSTRAP_ADMIN_EMAIL, BOOTSTRAP_ADMIN_NAME, BOOTSTRAP_ADMIN_PASSWORD } = process.env;
if (!DATABASE_URL || !BOOTSTRAP_ADMIN_NAME || !BOOTSTRAP_ADMIN_PASSWORD) {
    throw new Error("DATABASE_URL, BOOTSTRAP_ADMIN_NAME und BOOTSTRAP_ADMIN_PASSWORD müssen gesetzt sein.");
}
if (BOOTSTRAP_ADMIN_PASSWORD.length < 4) throw new Error("Das Bootstrap-Admin-Passwort muss mindestens 4 Zeichen lang sein.");
const databaseUrl: string = DATABASE_URL;
const adminName: string = BOOTSTRAP_ADMIN_NAME;
const adminPassword: string = BOOTSTRAP_ADMIN_PASSWORD;

async function main() {
    const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
    try {
        const email = BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
        const passwordHash = await hash(adminPassword, 12);
        const existing = await prisma.user.findFirst({ where: { name: { equals: adminName, mode: "insensitive" } }, select: { id: true } });
        const admin = await prisma.user.upsert({
            where: existing ? { id: existing.id } : { email: email || `bootstrap-${Date.now()}@local.invalid` },
            create: { name: adminName, email: email || null, passwordHash, role: "ADMIN", active: true },
            update: { name: adminName, passwordHash, role: "ADMIN", active: true },
            select: { id: true, email: true },
        });
        console.info(`Bootstrap-Administrator bereit: ${adminName} (${admin.id})`);

        const shiftTypeSeeds = [
            { name: "Morgenschicht", startsAt: "07:00", endsAt: "11:00", sortOrder: 1, minimumStaff: 2 },
            { name: "Nachmittag", startsAt: "14:00", endsAt: "17:00", sortOrder: 2, minimumStaff: 2 },
            { name: "Abendschicht", startsAt: "18:00", endsAt: "20:00", sortOrder: 3, minimumStaff: 1 },
        ];
        const shiftTypes = await Promise.all(shiftTypeSeeds.map((seed) => prisma.shiftType.upsert({
            where: { name: seed.name },
            create: seed,
            update: {},
        })));
        const typeByName = new Map(shiftTypes.map((type) => [type.name, type]));
        const templateSeeds = [
            { title: "Wasser wechseln", description: "Trinkwasser erneuern und Näpfe ausspülen.", shift: "Morgenschicht", priority: "NORMAL" as const },
            { title: "Futter auffüllen", description: "Körnerfutter für alle Volieren auffüllen.", shift: "Morgenschicht", priority: "NORMAL" as const },
            { title: "Volieren kontrollieren", description: "Gitter, Türen und Trinknäpfe prüfen.", shift: "Morgenschicht", priority: "NORMAL" as const },
            { title: "Wasser kontrollieren", description: "Wasserstände prüfen und bei Bedarf auffüllen.", shift: "Nachmittag", priority: "NORMAL" as const },
            { title: "Tiere zählen", description: "Bestand vor dem Verschließen prüfen.", shift: "Abendschicht", priority: "NORMAL" as const },
            { title: "Türen und Verschlüsse prüfen", description: "Alle Volierentüren sicher verschließen.", shift: "Abendschicht", priority: "HIGH" as const },
        ];
        for (const seed of templateSeeds) {
            const existing = await prisma.taskTemplate.findFirst({ where: { title: seed.title } });
            if (!existing) {
                const type = typeByName.get(seed.shift);
                if (!type) throw new Error(`Schichtart fehlt: ${seed.shift}`);
                await prisma.taskTemplate.create({
                    data: {
                        title: seed.title,
                        description: seed.description,
                        priority: seed.priority,
                        shiftTypes: { connect: [{ id: type.id }] },
                    },
                });
            }
        }

        const startDate = todayKey();
        const generatedShifts = generateShiftInstances(startDate, 30, shiftTypes);
        const templates = await prisma.taskTemplate.findMany({
            where: { active: true },
            include: { shiftTypes: { select: { id: true } } },
        });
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
            const occurrences = generatedShifts.flatMap((shift) => instantiateTaskTemplates(shift, templates.map((template) => ({
                id: template.id,
                title: template.title,
                description: template.description ?? undefined,
                priority: template.priority,
                active: template.active,
                shiftTypeIds: template.shiftTypes.map((type) => type.id),
                weekdays: template.weekdays,
            }))));
            await transaction.taskOccurrence.createMany({ data: occurrences, skipDuplicates: true });
        });
        console.info(`Voreinstellungen bereit: ${shiftTypes.length} Schichtarten, ${generatedShifts.length} Schichten.`);
    } finally {
        await prisma.$disconnect();
    }
}

main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
});
