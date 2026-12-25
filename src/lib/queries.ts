import "server-only";
import { prisma } from "@/lib/db";
import type { ShiftRecord } from "@/domain/operations";
import type {
  AppState,
  CareCaseRecord,
  HandoverRecord,
  TaskTemplateRecord,
  TeamMember,
} from "@/lib/initial-data";
import { initials, todayKey } from "@/lib/format";

function shiftDateRange() {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 180);
  const through = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 90,
  );
  return { from, through };
}

export async function getWorkspaceData(
  includeAudit = false,
  userId?: string,
): Promise<AppState> {
  const range = shiftDateRange();
  const today = todayKey();
  const todayDate = new Date(`${today}T00:00:00.000Z`);
  const oldestOpenShift = await prisma.shift.findFirst({
    where: { tasks: { some: { status: "OPEN" } } },
    orderBy: { date: "asc" },
    select: { date: true },
  });
  const from =
    oldestOpenShift && oldestOpenShift.date < range.from
      ? oldestOpenShift.date
      : range.from;
  const { through } = range;
  const [
    shifts,
    tasks,
    users,
    careCases,
    shiftTypes,
    templates,
    pigeons,
    chatMessages,
  ] = await Promise.all([
    prisma.shift.findMany({
      where: {
        date: { gte: from, lte: through },
        OR: [{ date: { lt: todayDate } }, { shiftType: { active: true } }],
      },
      include: {
        shiftType: true,
        assignments: {
          include: { user: { select: { id: true, name: true } } },
        },
        notes: { include: { author: { select: { id: true, name: true } } } },
      },
      orderBy: [{ date: "asc" }, { shiftType: { sortOrder: "asc" } }],
    }),
    prisma.taskOccurrence.findMany({
      where: {
        OR: [
          { status: "OPEN" },
          { shift: { date: { gte: from, lte: through } } },
        ],
      },
      include: { pigeon: true, completedBy: { select: { name: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.user.findMany({
      select: { id: true, name: true, role: true, active: true },
      orderBy: [{ active: "desc" }, { name: "asc" }],
    }),
    prisma.careCase.findMany({
      include: {
        pigeon: true,
        rules: { where: { active: true }, include: { shiftType: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.shiftType.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.taskTemplate.findMany({
      include: { shiftTypes: { select: { id: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.pigeon.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
    }),
    prisma.chatMessage.findMany({
      take: 300,
      include: { author: { select: { id: true, name: true } } },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  const adminEmails = includeAudit
    ? await prisma.user.findMany({ select: { id: true, email: true } })
    : [];
  const emailByUserId = new Map(
    adminEmails.map((user) => [user.id, user.email]),
  );
  const communicationRead = userId
    ? await prisma.communicationRead.findUnique({ where: { userId } })
    : null;
  const handoversReadAt = communicationRead?.handoversReadAt ?? new Date(0);
  const chatReadAt = communicationRead?.chatReadAt ?? new Date(0);

  const shiftRecords: ShiftRecord[] = shifts.map((shift) => ({
    id: shift.id,
    shiftTypeId: shift.shiftTypeId,
    date: shift.date.toISOString().slice(0, 10),
    typeName: shift.typeNameSnapshot ?? shift.shiftType.name,
    startsAt: shift.startsAtSnapshot ?? shift.shiftType.startsAt,
    endsAt: shift.endsAtSnapshot ?? shift.shiftType.endsAt,
    minimumStaff: shift.minimumStaffSnapshot ?? shift.shiftType.minimumStaff,
    assignments: shift.assignments.map(({ user }) => ({
      userId: user.id,
      name: user.name,
    })),
    isCompleted: shift.date.toISOString().slice(0, 10) < today,
  }));

  const taskRecords: AppState["tasks"] = tasks.map((task) => ({
    id: task.id,
    title: task.title,
    description: task.description ?? undefined,
    kind: task.kind,
    priority: task.priority,
    status: task.status,
    shiftId: task.shiftId,
    sourceShiftId: task.sourceShiftId,
    templateId: task.templateId ?? undefined,
    pigeon: task.pigeon
      ? `${task.pigeon.name}${task.pigeon.ringNumber ? ` · Ring ${task.pigeon.ringNumber}` : ""}`
      : undefined,
    careCaseId: task.careCaseId ?? undefined,
    completedBy: task.completedBy?.name ?? undefined,
    completedAt: task.completedAt?.toISOString(),
    note: task.note ?? undefined,
  }));

  const team: TeamMember[] = users.map((user) => ({
    id: user.id,
    name: user.name,
    email: emailByUserId.get(user.id) ?? undefined,
    role: user.role,
    active: user.active,
    initials: initials(user.name),
  }));

  const careCaseRecords: CareCaseRecord[] = careCases.map((careCase) => ({
    id: careCase.id,
    pigeonId: careCase.pigeon.id,
    pigeon: careCase.pigeon.name,
    ringNumber: careCase.pigeon.ringNumber ?? "Nicht hinterlegt",
    startedAt: careCase.startsOn.toISOString().slice(0, 10),
    endsAt: careCase.plannedEndOn?.toISOString().slice(0, 10),
    endedAt: careCase.endedAt?.toISOString().slice(0, 10),
    status: careCase.status,
    reason: careCase.reason,
    careNotes: careCase.careNotes ?? "",
    careTasks: careCase.rules.map(
      (rule) => `${rule.title} · ${rule.shiftType.name.toLowerCase()}`,
    ),
    rules: careCase.rules.map((rule) => ({
      id: rule.id,
      shiftTypeId: rule.shiftTypeId,
      title: rule.title,
      description: rule.description ?? undefined,
    })),
    photoDataUrl:
      careCase.photoData && careCase.photoMimeType
        ? `data:${careCase.photoMimeType};base64,${Buffer.from(careCase.photoData).toString("base64")}`
        : undefined,
  }));

  const handovers: HandoverRecord[] = shifts.flatMap((shift) =>
    shift.notes.map((note) => ({
      id: note.id,
      shiftId: shift.id,
      authorId: note.author.id,
      author: note.author.name,
      text: note.text,
      createdAt: note.createdAt.toISOString(),
      photoDataUrl:
        note.photoData && note.photoMimeType
          ? `data:${note.photoMimeType};base64,${Buffer.from(note.photoData).toString("base64")}`
          : undefined,
    })),
  );

  const chatMessageRecords: AppState["chatMessages"] = chatMessages.map(
    (message) => ({
      id: message.id,
      authorId: message.author.id,
      author: message.author.name,
      text: message.text ?? undefined,
      createdAt: message.createdAt.toISOString(),
      photoDataUrl:
        message.photoData && message.photoMimeType
          ? `data:${message.photoMimeType};base64,${Buffer.from(message.photoData).toString("base64")}`
          : undefined,
    }),
  );
  const unreadCommunication = {
    handovers: userId
      ? shifts.reduce(
          (count, shift) =>
            count +
            shift.notes.filter(
              (note) =>
                note.authorId !== userId && note.createdAt > handoversReadAt,
            ).length,
          0,
        )
      : 0,
    chat: userId
      ? chatMessages.filter(
          (message) =>
            message.authorId !== userId && message.createdAt > chatReadAt,
        ).length
      : 0,
  };

  const taskTemplateRecords: TaskTemplateRecord[] = templates.map(
    (template) => ({
      id: template.id,
      title: template.title,
      description: template.description ?? undefined,
      priority: template.priority,
      active: template.active,
      shiftTypeIds: template.shiftTypes.map((type) => type.id),
      weekdays: template.weekdays,
    }),
  );

  const auditRows = includeAudit
    ? await prisma.auditLog.findMany({
        take: 100,
        include: { actor: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
      })
    : [];

  return {
    shifts: shiftRecords,
    tasks: taskRecords,
    team,
    careCases: careCaseRecords,
    handovers,
    chatMessages: chatMessageRecords,
    unreadCommunication,
    shiftTypes,
    taskTemplates: taskTemplateRecords,
    pigeons: pigeons.map((pigeon) => ({
      id: pigeon.id,
      name: pigeon.name,
      ringNumber: pigeon.ringNumber ?? undefined,
      active: pigeon.active,
    })),
    auditEvents: auditRows.map((event) => ({
      id: event.id,
      action: event.action,
      entityType: event.entityType,
      entityId: event.entityId,
      actorName: event.actor?.name ?? undefined,
      metadata:
        event.metadata &&
        typeof event.metadata === "object" &&
        !Array.isArray(event.metadata)
          ? (event.metadata as Record<string, unknown>)
          : undefined,
      createdAt: event.createdAt.toISOString(),
    })),
  };
}
