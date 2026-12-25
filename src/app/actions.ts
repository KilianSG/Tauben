"use server";

import { compare, hash } from "bcryptjs";
import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import { z } from "zod";
import { validatePhotoDataUrl } from "@/domain/photo-validation";
import {
  getCurrentOrNextShift,
  getOverdueTasks,
  isShiftAvailableForSelfAssignment,
  type ShiftRecord,
  type TaskRecord,
} from "@/domain/operations";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { generateShiftRange } from "@/lib/shift-generation";

const idSchema = z.string().min(8).max(128);
const noteSchema = z.string().trim().max(500).optional();
const today = () => new Date().toISOString().slice(0, 10);

function parsePhoto(dataUrlInput: unknown) {
  if (
    dataUrlInput === undefined ||
    dataUrlInput === null ||
    dataUrlInput === ""
  )
    return {};
  return validatePhotoDataUrl(dataUrlInput);
}

async function requireUser(adminOnly = false) {
  const session = await getServerSession(authOptions);
  if (!session?.user.id) throw new Error("Bitte melde dich an.");
  const currentUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, email: true, role: true, active: true },
  });
  if (!currentUser?.active) throw new Error("Dieses Konto ist nicht aktiv.");
  if (adminOnly && currentUser.role !== "ADMIN")
    throw new Error("Keine Berechtigung für diese Aktion.");
  return currentUser;
}

export async function selfAssignToShift(shiftIdInput: unknown) {
  const actor = await requireUser();
  const shiftId = idSchema.parse(shiftIdInput);
  const shift = await prisma.shift.findUnique({
    where: { id: shiftId },
    include: { shiftType: true },
  });
  if (
    !shift ||
    !isShiftAvailableForSelfAssignment(
      { date: shift.date.toISOString().slice(0, 10) },
      today(),
    )
  )
    throw new Error(
      "Vergangene Schichten sind nicht mehr für eine Eintragung verfügbar.",
    );
  await prisma.$transaction(async (transaction) => {
    await transaction.shiftAssignment.create({
      data: { shiftId, userId: actor.id },
    });
    await transaction.auditLog.create({
      data: {
        actorId: actor.id,
        action: "SHIFT_SELF_ASSIGNED",
        entityType: "Shift",
        entityId: shiftId,
      },
    });
  });
  revalidatePath("/");
}

export async function leaveShift(shiftIdInput: unknown) {
  const actor = await requireUser();
  const shiftId = idSchema.parse(shiftIdInput);
  const shift = await prisma.shift.findUnique({
    where: { id: shiftId },
    include: { shiftType: { select: { startsAt: true } } },
  });
  if (
    !shift ||
    !isShiftAvailableForSelfAssignment(
      { date: shift.date.toISOString().slice(0, 10) },
      today(),
    )
  )
    throw new Error("Vergangene Schichten können nicht mehr geändert werden.");
  const removed = await prisma.$transaction(async (transaction) => {
    const result = await transaction.shiftAssignment.deleteMany({
      where: { shiftId, userId: actor.id },
    });
    if (!result.count) return false;
    await transaction.auditLog.create({
      data: {
        actorId: actor.id,
        action: "SHIFT_SELF_REMOVED",
        entityType: "Shift",
        entityId: shiftId,
      },
    });
    return true;
  });
  if (!removed) throw new Error("Du bist für diese Schicht nicht eingetragen.");
  revalidatePath("/");
}

export async function completeTask(taskIdInput: unknown, noteInput?: unknown) {
  const actor = await requireUser();
  const taskId = idSchema.parse(taskIdInput);
  const note = noteSchema.parse(noteInput);
  const updated = await prisma.$transaction(async (transaction) => {
    const result = await transaction.taskOccurrence.updateMany({
      where: { id: taskId, status: "OPEN" },
      data: {
        status: "DONE",
        completedAt: new Date(),
        completedById: actor.id,
        note: note || null,
      },
    });
    if (!result.count) return false;
    await transaction.auditLog.create({
      data: {
        actorId: actor.id,
        action: "TASK_COMPLETED",
        entityType: "TaskOccurrence",
        entityId: taskId,
      },
    });
    return true;
  });
  if (!updated)
    throw new Error(
      "Die Aufgabe wurde bereits geändert. Bitte aktualisiere die Ansicht.",
    );
  revalidatePath("/");
}

export async function reopenTask(taskIdInput: unknown) {
  const actor = await requireUser();
  const taskId = idSchema.parse(taskIdInput);
  const task = await prisma.taskOccurrence.findUnique({
    where: { id: taskId },
    select: {
      status: true,
      shift: {
        select: {
          assignments: { where: { userId: actor.id }, select: { id: true } },
        },
      },
    },
  });
  if (!task || task.status !== "DONE")
    throw new Error("Nur erledigte Aufgaben können wieder geöffnet werden.");
  if (actor.role !== "ADMIN" && task.shift.assignments.length === 0) {
    throw new Error(
      "Nur Admins oder eingetragene Mitarbeitende können diese Aufgabe wieder öffnen.",
    );
  }
  const reopened = await prisma.$transaction(async (transaction) => {
    const result = await transaction.taskOccurrence.updateMany({
      where: { id: taskId, status: "DONE" },
      data: { status: "OPEN", completedAt: null, completedById: null },
    });
    if (!result.count) return false;
    await transaction.auditLog.create({
      data: {
        actorId: actor.id,
        action: "TASK_REOPENED",
        entityType: "TaskOccurrence",
        entityId: taskId,
      },
    });
    return true;
  });
  if (!reopened)
    throw new Error(
      "Die Aufgabe wurde bereits geändert. Bitte aktualisiere die Ansicht.",
    );
  revalidatePath("/");
}

export async function updateTaskNote(taskIdInput: unknown, noteInput: unknown) {
  const actor = await requireUser();
  const taskId = idSchema.parse(taskIdInput);
  const note = noteSchema.parse(noteInput);
  const result = await prisma.$transaction(async (transaction) => {
    const updated = await transaction.taskOccurrence.updateMany({
      where: { id: taskId, status: { in: ["OPEN", "DONE"] } },
      data: { note: note || null },
    });
    if (!updated.count) return false;
    await transaction.auditLog.create({
      data: {
        actorId: actor.id,
        action: "TASK_NOTE_UPDATED",
        entityType: "TaskOccurrence",
        entityId: taskId,
      },
    });
    return true;
  });
  if (!result)
    throw new Error("Die Aufgabe kann nicht mehr bearbeitet werden.");
  revalidatePath("/");
}

export async function updateTaskOccurrence(input: unknown) {
  const actor = await requireUser(true);
  const data = z
    .object({
      taskId: idSchema,
      title: z.string().trim().min(2).max(120),
      description: z.string().trim().max(1000).optional(),
      priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]),
    })
    .parse(input);
  await prisma.$transaction(async (transaction) => {
    const before = await transaction.taskOccurrence.findUniqueOrThrow({
      where: { id: data.taskId },
      select: { title: true, description: true, priority: true, status: true },
    });
    if (before.status === "CLOSED")
      throw new Error("Geschlossene Aufgaben können nicht bearbeitet werden.");
    await transaction.taskOccurrence.update({
      where: { id: data.taskId },
      data: {
        title: data.title,
        description: data.description || null,
        priority: data.priority,
      },
    });
    await transaction.auditLog.create({
      data: {
        actorId: actor.id,
        action: "TASK_DETAILS_UPDATED",
        entityType: "TaskOccurrence",
        entityId: data.taskId,
        metadata: {
          oldTitle: before.title,
          title: data.title,
          priority: data.priority,
        },
      },
    });
  });
  revalidatePath("/");
}

export async function createExtraTask(input: unknown) {
  const actor = await requireUser(true);
  const data = z
    .object({
      shiftId: idSchema,
      title: z.string().trim().min(2).max(120),
      description: z.string().trim().max(1000).optional(),
      priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]),
    })
    .parse(input);
  const shift = await prisma.shift.findUnique({
    where: { id: data.shiftId },
    select: { id: true, date: true },
  });
  if (!shift || shift.date.toISOString().slice(0, 10) < today())
    throw new Error(
      "Sonderaufgaben können nur zukünftigen Schichten zugeordnet werden.",
    );
  const task = await prisma.$transaction(async (transaction) => {
    const created = await transaction.taskOccurrence.create({
      data: {
        title: data.title,
        description: data.description || null,
        kind: "EXTRA",
        priority: data.priority,
        shiftId: data.shiftId,
        sourceShiftId: data.shiftId,
      },
    });
    await transaction.auditLog.create({
      data: {
        actorId: actor.id,
        action: "EXTRA_TASK_CREATED",
        entityType: "TaskOccurrence",
        entityId: created.id,
      },
    });
    return created;
  });
  revalidatePath("/");
  return { id: task.id };
}

export async function setShiftAssignments(
  shiftIdInput: unknown,
  userIdsInput: unknown,
) {
  const actor = await requireUser(true);
  const shiftId = idSchema.parse(shiftIdInput);
  const userIds = z.array(idSchema).max(50).parse(userIdsInput);
  if (new Set(userIds).size !== userIds.length)
    throw new Error(
      "Eine Person darf nur einmal pro Schicht eingetragen sein.",
    );
  const shift = await prisma.shift.findUnique({ where: { id: shiftId } });
  if (!shift) throw new Error("Schicht nicht gefunden.");
  const currentDay = shift.date.toISOString().slice(0, 10);
  const [activeUsers, existingAssignments] = await Promise.all([
    prisma.user.findMany({
      where: { id: { in: userIds }, active: true },
      select: { id: true },
    }),
    prisma.shiftAssignment.findMany({
      where: { shiftId },
      select: { userId: true },
    }),
  ]);
  const allowedIds = new Set([
    ...activeUsers.map((entry) => entry.id),
    ...existingAssignments.map((entry) => entry.userId),
  ]);
  if (userIds.some((userId) => !allowedIds.has(userId)))
    throw new Error(
      "Deaktivierte Mitarbeitende können nicht neu eingetragen werden.",
    );
  await prisma.$transaction(async (transaction) => {
    await transaction.shiftAssignment.deleteMany({ where: { shiftId } });
    if (userIds.length)
      await transaction.shiftAssignment.createMany({
        data: userIds.map((userId) => ({ shiftId, userId })),
      });
    await transaction.auditLog.create({
      data: {
        actorId: actor.id,
        action: "SHIFT_ASSIGNMENTS_CHANGED",
        entityType: "Shift",
        entityId: shiftId,
        metadata: { date: currentDay, userIds },
      },
    });
  });
  revalidatePath("/");
}

export async function addShiftHandover(
  shiftIdInput: unknown,
  textInput: unknown,
  photoInput?: unknown,
) {
  const actor = await requireUser();
  const shiftId = idSchema.parse(shiftIdInput);
  const text = z.string().trim().min(2).max(1000).parse(textInput);
  const photo = parsePhoto(photoInput);
  if (actor.role !== "ADMIN") {
    const assigned = await prisma.shiftAssignment.findUnique({
      where: { shiftId_userId: { shiftId, userId: actor.id } },
      select: { id: true },
    });
    if (!assigned)
      throw new Error(
        "Nur eingetragene Mitarbeitende können für diese Schicht eine Übergabe erfassen.",
      );
  }
  const note = await prisma.$transaction(async (transaction) => {
    const created = await transaction.shiftNote.create({
      data: { shiftId, authorId: actor.id, text, ...photo },
    });
    await transaction.auditLog.create({
      data: {
        actorId: actor.id,
        action: "HANDOVER_CREATED",
        entityType: "ShiftNote",
        entityId: created.id,
      },
    });
    return created;
  });
  revalidatePath("/");
  return { id: note.id };
}

export async function addChatMessage(textInput: unknown, photoInput?: unknown) {
  const actor = await requireUser();
  const text = z.string().trim().max(1000).optional().parse(textInput);
  const photo = parsePhoto(photoInput);
  if (!text && !photo.photoData) {
    throw new Error("Eine Nachricht oder ein Foto ist erforderlich.");
  }
  const message = await prisma.$transaction(async (transaction) => {
    const created = await transaction.chatMessage.create({
      data: {
        authorId: actor.id,
        text: text || null,
        ...photo,
      },
    });
    await transaction.auditLog.create({
      data: {
        actorId: actor.id,
        action: "CHAT_MESSAGE_CREATED",
        entityType: "ChatMessage",
        entityId: created.id,
      },
    });
    return created;
  });
  revalidatePath("/");
  return { id: message.id };
}

export async function markCommunicationRead(kindInput: unknown) {
  const actor = await requireUser();
  const kind = z.enum(["handovers", "chat"]).parse(kindInput);
  const now = new Date();
  await prisma.communicationRead.upsert({
    where: { userId: actor.id },
    create: {
      userId: actor.id,
      handoversReadAt: kind === "handovers" ? now : new Date(0),
      chatReadAt: kind === "chat" ? now : new Date(0),
    },
    update:
      kind === "handovers" ? { handoversReadAt: now } : { chatReadAt: now },
  });
  revalidatePath("/");
}

export async function deleteChatMessage(messageIdInput: unknown) {
  const actor = await requireUser();
  const messageId = idSchema.parse(messageIdInput);
  const message = await prisma.chatMessage.findUnique({
    where: { id: messageId },
    select: {
      authorId: true,
      author: { select: { name: true } },
      text: true,
      photoData: true,
    },
  });
  if (!message) throw new Error("Nachricht wurde nicht gefunden.");
  if (actor.role !== "ADMIN" && message.authorId !== actor.id) {
    throw new Error("Du darfst diese Nachricht nicht löschen.");
  }
  await prisma.$transaction(async (transaction) => {
    await transaction.chatMessage.delete({ where: { id: messageId } });
    await transaction.auditLog.create({
      data: {
        actorId: actor.id,
        action: "CHAT_MESSAGE_DELETED",
        entityType: "ChatMessage",
        entityId: messageId,
        metadata: {
          author: message.author.name,
          text: message.text?.slice(0, 120),
          hadPhoto: Boolean(message.photoData),
        },
      },
    });
  });
  revalidatePath("/");
}

export async function deleteShiftHandover(noteIdInput: unknown) {
  const actor = await requireUser();
  const noteId = idSchema.parse(noteIdInput);
  const note = await prisma.shiftNote.findUnique({
    where: { id: noteId },
    select: {
      authorId: true,
      author: { select: { name: true } },
      text: true,
      photoData: true,
      shift: {
        select: {
          date: true,
          shiftType: { select: { name: true } },
        },
      },
    },
  });
  if (!note) throw new Error("Übergabe wurde nicht gefunden.");
  if (actor.role !== "ADMIN" && note.authorId !== actor.id) {
    throw new Error("Du darfst diese Übergabe nicht löschen.");
  }
  await prisma.$transaction(async (transaction) => {
    await transaction.shiftNote.delete({ where: { id: noteId } });
    await transaction.auditLog.create({
      data: {
        actorId: actor.id,
        action: "HANDOVER_DELETED",
        entityType: "ShiftNote",
        entityId: noteId,
        metadata: {
          author: note.author.name,
          text: note.text.slice(0, 120),
          date: note.shift.date.toISOString().slice(0, 10),
          shift: note.shift.shiftType.name,
          hadPhoto: Boolean(note.photoData),
        },
      },
    });
  });
  revalidatePath("/");
}

export async function createEmployee(input: unknown) {
  const actor = await requireUser(true);
  const data = z
    .object({
      name: z.string().trim().min(2).max(100),
      password: z.string().min(4).max(200),
    })
    .parse(input);
  const duplicate = await prisma.user.findFirst({
    where: { name: { equals: data.name, mode: "insensitive" } },
    select: { id: true },
  });
  if (duplicate) throw new Error("Dieser Benutzername ist bereits vergeben.");
  const created = await prisma.$transaction(async (transaction) => {
    const user = await transaction.user.create({
      data: {
        name: data.name,
        passwordHash: await hash(data.password, 12),
        role: "STAFF",
      },
    });
    await transaction.auditLog.create({
      data: {
        actorId: actor.id,
        action: "USER_CREATED",
        entityType: "User",
        entityId: user.id,
        metadata: { role: user.role },
      },
    });
    return user;
  });
  revalidatePath("/");
  return { id: created.id, name: created.name };
}

export async function updateEmployeeDetails(input: unknown) {
  const actor = await requireUser(true);
  const data = z
    .object({ userId: idSchema, name: z.string().trim().min(2).max(100) })
    .parse(input);
  const duplicate = await prisma.user.findFirst({
    where: {
      id: { not: data.userId },
      name: { equals: data.name, mode: "insensitive" },
    },
    select: { id: true },
  });
  if (duplicate) throw new Error("Dieser Benutzername ist bereits vergeben.");
  await prisma.$transaction(async (transaction) => {
    await transaction.user.update({
      where: { id: data.userId },
      data: { name: data.name },
    });
    await transaction.auditLog.create({
      data: {
        actorId: actor.id,
        action: "USER_DETAILS_UPDATED",
        entityType: "User",
        entityId: data.userId,
      },
    });
  });
  revalidatePath("/");
}

export async function changeOwnPassword(input: unknown) {
  const actor = await requireUser();
  const data = z
    .object({
      currentPassword: z.string().min(1).max(200),
      newPassword: z.string().min(4).max(200),
    })
    .parse(input);
  const user = await prisma.user.findUnique({
    where: { id: actor.id },
    select: { passwordHash: true },
  });
  if (!user || !(await compare(data.currentPassword, user.passwordHash))) {
    throw new Error("Das aktuelle Passwort ist falsch.");
  }
  await prisma.user.update({
    where: { id: actor.id },
    data: { passwordHash: await hash(data.newPassword, 12) },
  });
  revalidatePath("/");
}

export async function setEmployeeActive(
  userIdInput: unknown,
  activeInput: unknown,
) {
  const actor = await requireUser(true);
  const userId = idSchema.parse(userIdInput);
  const active = z.boolean().parse(activeInput);
  if (userId === actor.id && !active)
    throw new Error("Du kannst dein eigenes Konto nicht deaktivieren.");
  await prisma.$transaction(async (transaction) => {
    const target = await transaction.user.findUniqueOrThrow({
      where: { id: userId },
      select: { name: true },
    });
    await transaction.user.update({ where: { id: userId }, data: { active } });
    await transaction.auditLog.create({
      data: {
        actorId: actor.id,
        action: active ? "USER_REACTIVATED" : "USER_DEACTIVATED",
        entityType: "User",
        entityId: userId,
        metadata: { name: target.name, active },
      },
    });
  });
  revalidatePath("/");
}

export async function setEmployeeRole(
  userIdInput: unknown,
  roleInput: unknown,
) {
  const actor = await requireUser(true);
  const userId = idSchema.parse(userIdInput);
  const role = z.enum(["ADMIN", "STAFF"]).parse(roleInput);
  if (userId === actor.id && role !== "ADMIN")
    throw new Error("Du kannst deine eigene Admin-Rolle nicht entfernen.");
  await prisma.$transaction(async (transaction) => {
    await transaction.user.update({ where: { id: userId }, data: { role } });
    await transaction.auditLog.create({
      data: {
        actorId: actor.id,
        action: "USER_ROLE_CHANGED",
        entityType: "User",
        entityId: userId,
        metadata: { role },
      },
    });
  });
  revalidatePath("/");
}

export async function createShiftType(input: unknown) {
  const actor = await requireUser(true);
  const data = z
    .object({
      name: z.string().trim().min(2).max(60),
      startsAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
      endsAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
      sortOrder: z.number().int().min(0).max(100),
      minimumStaff: z.number().int().min(1).max(50),
    })
    .parse(input);
  const created = await prisma.$transaction(async (transaction) => {
    const type = await transaction.shiftType.create({ data });
    await transaction.auditLog.create({
      data: {
        actorId: actor.id,
        action: "SHIFT_TYPE_CREATED",
        entityType: "ShiftType",
        entityId: type.id,
        metadata: {
          name: type.name,
          startsAt: type.startsAt,
          endsAt: type.endsAt,
        },
      },
    });
    return type;
  });
  revalidatePath("/");
  return { id: created.id };
}

export async function updateShiftType(input: unknown) {
  const actor = await requireUser(true);
  const data = z
    .object({
      id: idSchema,
      name: z.string().trim().min(2).max(60),
      startsAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
      endsAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
      sortOrder: z.number().int().min(0).max(100),
      minimumStaff: z.number().int().min(1).max(50),
    })
    .parse(input);
  await prisma.$transaction(async (transaction) => {
    const previous = await transaction.shiftType.findUniqueOrThrow({
      where: { id: data.id },
    });
    await transaction.shift.updateMany({
      where: {
        shiftTypeId: data.id,
        date: { lt: new Date(`${today()}T00:00:00.000Z`) },
        typeNameSnapshot: null,
      },
      data: {
        typeNameSnapshot: previous.name,
        startsAtSnapshot: previous.startsAt,
        endsAtSnapshot: previous.endsAt,
        minimumStaffSnapshot: previous.minimumStaff,
      },
    });
    await transaction.shiftType.update({
      where: { id: data.id },
      data: {
        name: data.name,
        startsAt: data.startsAt,
        endsAt: data.endsAt,
        sortOrder: data.sortOrder,
        minimumStaff: data.minimumStaff,
      },
    });
    await transaction.shift.updateMany({
      where: {
        shiftTypeId: data.id,
        date: { gte: new Date(`${today()}T00:00:00.000Z`) },
      },
      data: {
        typeNameSnapshot: data.name,
        startsAtSnapshot: data.startsAt,
        endsAtSnapshot: data.endsAt,
        minimumStaffSnapshot: data.minimumStaff,
      },
    });
    await transaction.auditLog.create({
      data: {
        actorId: actor.id,
        action: "SHIFT_TYPE_UPDATED",
        entityType: "ShiftType",
        entityId: data.id,
        metadata: {
          oldTitle: previous.name,
          title: data.name,
          startsAt: data.startsAt,
          endsAt: data.endsAt,
        },
      },
    });
  });
  revalidatePath("/");
  return generateShiftRange(today(), 60, actor.id);
}

export async function setShiftTypeActive(
  shiftTypeIdInput: unknown,
  activeInput: unknown,
) {
  const actor = await requireUser(true);
  const shiftTypeId = idSchema.parse(shiftTypeIdInput);
  const active = z.boolean().parse(activeInput);
  await prisma.$transaction(async (transaction) => {
    const target = await transaction.shiftType.findUniqueOrThrow({
      where: { id: shiftTypeId },
      select: { name: true },
    });
    await transaction.shiftType.update({
      where: { id: shiftTypeId },
      data: { active },
    });
    await transaction.auditLog.create({
      data: {
        actorId: actor.id,
        action: active ? "SHIFT_TYPE_ACTIVATED" : "SHIFT_TYPE_DEACTIVATED",
        entityType: "ShiftType",
        entityId: shiftTypeId,
        metadata: { name: target.name, active },
      },
    });
  });
  if (active) await generateShiftRange(today(), 60, actor.id);
  revalidatePath("/");
}

export async function createTaskTemplate(input: unknown) {
  const actor = await requireUser(true);
  const data = z
    .object({
      title: z.string().trim().min(2).max(120),
      description: z.string().trim().max(1000).optional(),
      priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]),
      shiftTypeIds: z.array(idSchema).min(1).max(20),
      weekdays: z.array(z.number().int().min(0).max(6)).max(7),
    })
    .parse(input);
  const template = await prisma.$transaction(async (transaction) => {
    const created = await transaction.taskTemplate.create({
      data: {
        title: data.title,
        description: data.description || null,
        priority: data.priority,
        weekdays: [...new Set(data.weekdays)],
        shiftTypes: { connect: data.shiftTypeIds.map((id) => ({ id })) },
      },
    });
    await transaction.auditLog.create({
      data: {
        actorId: actor.id,
        action: "TASK_TEMPLATE_CREATED",
        entityType: "TaskTemplate",
        entityId: created.id,
      },
    });
    return created;
  });
  revalidatePath("/");
  return { id: template.id };
}

export async function updateTaskTemplate(input: unknown) {
  const actor = await requireUser(true);
  const data = z
    .object({
      id: idSchema,
      title: z.string().trim().min(2).max(120),
      description: z.string().trim().max(1000).optional(),
      priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]),
      shiftTypeIds: z.array(idSchema).min(1).max(20),
      weekdays: z.array(z.number().int().min(0).max(6)).max(7),
    })
    .parse(input);
  await prisma.$transaction(async (transaction) => {
    await transaction.taskTemplate.update({
      where: { id: data.id },
      data: {
        title: data.title,
        description: data.description || null,
        priority: data.priority,
        weekdays: [...new Set(data.weekdays)],
        shiftTypes: { set: data.shiftTypeIds.map((id) => ({ id })) },
      },
    });
    await transaction.auditLog.create({
      data: {
        actorId: actor.id,
        action: "TASK_TEMPLATE_UPDATED",
        entityType: "TaskTemplate",
        entityId: data.id,
      },
    });
  });
  revalidatePath("/");
  return generateShiftRange(today(), 60, actor.id);
}

export async function setTaskTemplateActive(
  templateIdInput: unknown,
  activeInput: unknown,
) {
  const actor = await requireUser(true);
  const templateId = idSchema.parse(templateIdInput);
  const active = z.boolean().parse(activeInput);
  await prisma.$transaction(async (transaction) => {
    await transaction.taskTemplate.update({
      where: { id: templateId },
      data: { active },
    });
    await transaction.auditLog.create({
      data: {
        actorId: actor.id,
        action: active
          ? "TASK_TEMPLATE_ACTIVATED"
          : "TASK_TEMPLATE_DEACTIVATED",
        entityType: "TaskTemplate",
        entityId: templateId,
      },
    });
  });
  if (active) await generateShiftRange(today(), 60, actor.id);
  revalidatePath("/");
}

export async function createCareCase(input: unknown) {
  const actor = await requireUser(true);
  const data = z
    .object({
      pigeonId: idSchema,
      startsOn: z.string().date(),
      plannedEndOn: z.string().date().optional(),
      reason: z.string().trim().min(2).max(500),
      careNotes: z.string().trim().max(2000).optional(),
      photoDataUrl: z.string().max(850_000).optional(),
      rules: z
        .array(
          z.object({
            shiftTypeId: idSchema,
            title: z.string().trim().min(2).max(120),
            description: z.string().trim().max(1000).optional(),
            startDate: z.string().date(),
            endDate: z.string().date().optional(),
          }),
        )
        .max(20),
    })
    .parse(input);
  const photo = parsePhoto(data.photoDataUrl);
  const careCase = await prisma.$transaction(async (transaction) => {
    const created = await transaction.careCase.create({
      data: {
        pigeonId: data.pigeonId,
        startsOn: new Date(`${data.startsOn}T00:00:00.000Z`),
        plannedEndOn: data.plannedEndOn
          ? new Date(`${data.plannedEndOn}T00:00:00.000Z`)
          : null,
        reason: data.reason,
        careNotes: data.careNotes || null,
        ...photo,
        rules: {
          create: data.rules.map((rule) => ({
            shiftTypeId: rule.shiftTypeId,
            title: rule.title,
            description: rule.description || null,
            startDate: new Date(`${rule.startDate}T00:00:00.000Z`),
            endDate: rule.endDate
              ? new Date(`${rule.endDate}T00:00:00.000Z`)
              : null,
          })),
        },
      },
    });
    await transaction.auditLog.create({
      data: {
        actorId: actor.id,
        action: "CARE_CASE_STARTED",
        entityType: "CareCase",
        entityId: created.id,
      },
    });
    return created;
  });
  revalidatePath("/");
  return { id: careCase.id };
}

export async function updateCareCase(input: unknown) {
  const actor = await requireUser(true);
  const data = z
    .object({
      careCaseId: idSchema,
      reason: z.string().trim().min(2).max(500),
      careNotes: z.string().trim().max(2000).optional(),
      plannedEndOn: z.string().date().optional(),
      rules: z
        .array(
          z.object({
            id: idSchema.optional(),
            shiftTypeId: idSchema,
            title: z.string().trim().min(2).max(120),
            description: z.string().trim().max(1000).optional(),
          }),
        )
        .min(1)
        .max(20),
    })
    .parse(input);
  await prisma.$transaction(async (transaction) => {
    const careCase = await transaction.careCase.findUniqueOrThrow({
      where: { id: data.careCaseId },
      select: { status: true, startsOn: true },
    });
    if (careCase.status !== "ACTIVE")
      throw new Error("Beendete Pflegefälle können nicht bearbeitet werden.");
    const plannedEnd = data.plannedEndOn
      ? new Date(`${data.plannedEndOn}T00:00:00.000Z`)
      : null;
    if (plannedEnd && plannedEnd < careCase.startsOn)
      throw new Error("Das geplante Ende darf nicht vor dem Beginn liegen.");
    await transaction.careCase.update({
      where: { id: data.careCaseId },
      data: {
        reason: data.reason,
        careNotes: data.careNotes || null,
        plannedEndOn: plannedEnd,
      },
    });
    const existingRules = await transaction.careTaskRule.findMany({
      where: { careCaseId: data.careCaseId, active: true },
      select: { id: true },
    });
    const requestedIds = new Set(
      data.rules.flatMap((rule) => (rule.id ? [rule.id] : [])),
    );
    await transaction.careTaskRule.updateMany({
      where: {
        careCaseId: data.careCaseId,
        id: { notIn: [...requestedIds] },
        active: true,
      },
      data: { active: false },
    });
    for (const rule of data.rules) {
      if (
        rule.id &&
        existingRules.some((existing) => existing.id === rule.id)
      ) {
        await transaction.careTaskRule.update({
          where: { id: rule.id },
          data: {
            shiftTypeId: rule.shiftTypeId,
            title: rule.title,
            description: rule.description || null,
            endDate: plannedEnd,
          },
        });
      } else {
        await transaction.careTaskRule.create({
          data: {
            careCaseId: data.careCaseId,
            shiftTypeId: rule.shiftTypeId,
            title: rule.title,
            description: rule.description || null,
            startDate: careCase.startsOn,
            endDate: plannedEnd,
          },
        });
      }
    }
    await transaction.taskOccurrence.updateMany({
      where: {
        careCaseId: data.careCaseId,
        status: "OPEN",
        careTaskRule: { active: false },
        shift: { date: { gte: new Date(`${today()}T00:00:00.000Z`) } },
      },
      data: {
        status: "CLOSED",
        note: "Pflegeaufgabe wurde aus dem Pflegefall entfernt.",
      },
    });
    const rules = await transaction.careTaskRule.findMany({
      where: { careCaseId: data.careCaseId, active: true },
      select: {
        id: true,
        title: true,
        description: true,
        shiftTypeId: true,
        startDate: true,
      },
    });
    const horizonEnd = new Date(`${today()}T00:00:00.000Z`);
    horizonEnd.setUTCDate(horizonEnd.getUTCDate() + 90);
    const rangeEnd =
      plannedEnd && plannedEnd < horizonEnd ? plannedEnd : horizonEnd;
    const shifts = await transaction.shift.findMany({
      where: {
        date: {
          gte: new Date(`${today()}T00:00:00.000Z`),
          lte: rangeEnd,
        },
      },
      select: { id: true, date: true, shiftTypeId: true },
    });
    const pigeon = await transaction.careCase.findUniqueOrThrow({
      where: { id: data.careCaseId },
      select: { pigeonId: true },
    });

    const desired = shifts.flatMap((shift) =>
      rules
        .filter(
          (rule) =>
            rule.shiftTypeId === shift.shiftTypeId &&
            rule.startDate <= shift.date &&
            (!plannedEnd || shift.date <= plannedEnd),
        )
        .map((rule) => ({
          id: `${rule.id}:${shift.id}`,
          title: rule.title,
          description: rule.description,
          kind: "CARE" as const,
          priority: "HIGH" as const,
          status: "OPEN" as const,
          shiftId: shift.id,
          sourceShiftId: shift.id,
          careCaseId: data.careCaseId,
          pigeonId: pigeon.pigeonId,
          careTaskRuleId: rule.id,
        })),
    );

    for (const task of desired) {
      const existing = await transaction.taskOccurrence.findUnique({
        where: {
          careTaskRuleId_shiftId: {
            careTaskRuleId: task.careTaskRuleId,
            shiftId: task.shiftId,
          },
        },
        select: { id: true, status: true, note: true },
      });
      if (!existing) {
        await transaction.taskOccurrence.create({ data: task });
        continue;
      }
      if (
        existing.status === "OPEN" ||
        (existing.status === "CLOSED" &&
          existing.note === "Pflegefall-Ende wurde vorgezogen.")
      ) {
        await transaction.taskOccurrence.update({
          where: { id: existing.id },
          data: {
            title: task.title,
            description: task.description,
            pigeonId: task.pigeonId,
            status: "OPEN",
            note: null,
            completedAt: null,
            completedById: null,
          },
        });
      }
    }

    if (plannedEnd) {
      await transaction.taskOccurrence.updateMany({
        where: {
          careCaseId: data.careCaseId,
          status: "OPEN",
          shift: { date: { gt: plannedEnd } },
        },
        data: { status: "CLOSED", note: "Pflegefall-Ende wurde vorgezogen." },
      });
    }
    await transaction.auditLog.create({
      data: {
        actorId: actor.id,
        action: "CARE_CASE_UPDATED",
        entityType: "CareCase",
        entityId: data.careCaseId,
      },
    });
  });
  revalidatePath("/");
}

export async function createPigeon(input: unknown) {
  const actor = await requireUser(true);
  const data = z
    .object({
      name: z.string().trim().min(1).max(100),
      ringNumber: z.string().trim().max(40).optional(),
      note: z.string().trim().max(1000).optional(),
      replaceInactive: z.boolean().optional().default(false),
    })
    .parse(input);
  const pigeon = await prisma.$transaction(async (transaction) => {
    const ringNumber = data.ringNumber || null;
    if (ringNumber) {
      const existing = await transaction.pigeon.findUnique({
        where: { ringNumber },
        include: { _count: { select: { careCases: true, tasks: true } } },
      });
      if (existing?.active) {
        throw new Error(
          `Ringnummer ${ringNumber} ist bereits einer aktiven Taube zugeordnet.`,
        );
      }
      if (existing && !data.replaceInactive) {
        throw new Error(
          `REPLACE_INACTIVE_PIGEON:${existing.name}:${ringNumber}`,
        );
      }
      if (existing) {
        if (existing._count.careCases === 0 && existing._count.tasks === 0) {
          await transaction.pigeon.delete({ where: { id: existing.id } });
        } else {
          await transaction.pigeon.update({
            where: { id: existing.id },
            data: {
              ringNumber: null,
              note: [
                existing.note,
                `Ringnummer ${ringNumber} wurde für einen Ersatzfreigabe.`,
              ]
                .filter(Boolean)
                .join("\n"),
            },
          });
        }
        await transaction.auditLog.create({
          data: {
            actorId: actor.id,
            action: "PIGEON_REPLACED",
            entityType: "Pigeon",
            entityId: existing.id,
            metadata: {
              releasedRingNumber: ringNumber,
              replacementName: data.name,
            },
          },
        });
      }
    }
    const created = await transaction.pigeon.create({
      data: {
        name: data.name,
        ringNumber,
        note: data.note || null,
      },
    });
    await transaction.auditLog.create({
      data: {
        actorId: actor.id,
        action: "PIGEON_CREATED",
        entityType: "Pigeon",
        entityId: created.id,
        metadata: {
          name: created.name,
          releasedRingNumber: created.ringNumber,
        },
      },
    });
    return created;
  });
  revalidatePath("/");
  return { id: pigeon.id };
}

export async function setPigeonActive(
  pigeonIdInput: unknown,
  activeInput: unknown,
) {
  const actor = await requireUser(true);
  const pigeonId = idSchema.parse(pigeonIdInput);
  const active = z.boolean().parse(activeInput);
  await prisma.$transaction(async (transaction) => {
    const target = await transaction.pigeon.findUniqueOrThrow({
      where: { id: pigeonId },
      select: { name: true, ringNumber: true },
    });
    await transaction.pigeon.update({
      where: { id: pigeonId },
      data: { active },
    });
    await transaction.auditLog.create({
      data: {
        actorId: actor.id,
        action: active ? "PIGEON_ACTIVATED" : "PIGEON_DEACTIVATED",
        entityType: "Pigeon",
        entityId: pigeonId,
        metadata: {
          name: target.name,
          releasedRingNumber: target.ringNumber,
          active,
        },
      },
    });
  });
  revalidatePath("/");
}

export async function endCareCase(careCaseIdInput: unknown) {
  const actor = await requireUser(true);
  const careCaseId = idSchema.parse(careCaseIdInput);
  await prisma.$transaction(async (transaction) => {
    await transaction.careCase.update({
      where: { id: careCaseId },
      data: { status: "ENDED", endedAt: new Date() },
    });
    await transaction.careTaskRule.updateMany({
      where: { careCaseId },
      data: { active: false },
    });
    await transaction.taskOccurrence.updateMany({
      where: {
        careCaseId,
        status: "OPEN",
        shift: { date: { gt: new Date(`${today()}T00:00:00.000Z`) } },
      },
      data: {
        status: "CLOSED",
        note: "Pflegefall beendet; zukünftige Pflegeaufgabe entfällt.",
      },
    });
    await transaction.auditLog.create({
      data: {
        actorId: actor.id,
        action: "CARE_CASE_ENDED",
        entityType: "CareCase",
        entityId: careCaseId,
      },
    });
  });
  revalidatePath("/");
}

export async function closeTask(taskIdInput: unknown, reasonInput?: unknown) {
  const actor = await requireUser(true);
  const taskId = idSchema.parse(taskIdInput);
  const reason =
    reasonInput === undefined
      ? "Durch Administration ohne Einzelfallbegründung geschlossen."
      : z.string().trim().min(3).max(500).parse(reasonInput);
  const closed = await prisma.$transaction(async (transaction) => {
    const task = await transaction.taskOccurrence.findUnique({
      where: { id: taskId },
      select: {
        kind: true,
        templateId: true,
        shift: {
          select: { date: true, shiftType: { select: { sortOrder: true } } },
        },
      },
    });
    if (!task) return 0;
    const relatedTasks =
      task.kind === "STANDARD" && task.templateId
        ? await transaction.taskOccurrence.findMany({
            where: { templateId: task.templateId, status: "OPEN" },
            select: {
              id: true,
              shift: {
                select: {
                  date: true,
                  shiftType: { select: { sortOrder: true } },
                },
              },
            },
          })
        : [];
    const targetKey = `${task.shift.date.toISOString().slice(0, 10)}-${String(task.shift.shiftType.sortOrder).padStart(2, "0")}`;
    const relatedIds = relatedTasks
      .filter(
        (entry) =>
          `${entry.shift.date.toISOString().slice(0, 10)}-${String(entry.shift.shiftType.sortOrder).padStart(2, "0")}` <=
          targetKey,
      )
      .map((entry) => entry.id);
    const scope =
      task.kind === "STANDARD" && task.templateId
        ? { id: { in: relatedIds } }
        : { id: taskId };
    const result = await transaction.taskOccurrence.updateMany({
      where: { ...scope, status: "OPEN" },
      data: { status: "CLOSED", note: reason },
    });
    if (!result.count) return 0;
    await transaction.auditLog.create({
      data: {
        actorId: actor.id,
        action: "TASK_CONSCIOUSLY_CLOSED",
        entityType: "TaskOccurrence",
        entityId: taskId,
        metadata: {
          reason,
          closedCount: result.count,
          templateId: task.templateId,
        },
      },
    });
    return result.count;
  });
  if (!closed) throw new Error("Die Aufgabe ist nicht mehr offen.");
  revalidatePath("/");
  return { closedCount: closed };
}

export async function closeOverdueTasks() {
  const actor = await requireUser(true);
  const now = new Date();
  const currentDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const currentTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const [shiftRows, taskRows] = await Promise.all([
    prisma.shift.findMany({
      include: { shiftType: { select: { startsAt: true, endsAt: true } } },
      orderBy: [{ date: "asc" }, { shiftType: { sortOrder: "asc" } }],
    }),
    prisma.taskOccurrence.findMany({
      where: { status: "OPEN" },
      select: {
        id: true,
        title: true,
        kind: true,
        priority: true,
        status: true,
        shiftId: true,
        sourceShiftId: true,
      },
    }),
  ]);
  const shifts: ShiftRecord[] = shiftRows.map((shift) => ({
    id: shift.id,
    date: shift.date.toISOString().slice(0, 10),
    typeName: shift.typeNameSnapshot ?? "",
    startsAt: shift.startsAtSnapshot ?? shift.shiftType.startsAt,
    endsAt: shift.endsAtSnapshot ?? shift.shiftType.endsAt,
    minimumStaff: shift.minimumStaffSnapshot ?? 1,
    assignments: [],
  }));
  const tasks: TaskRecord[] = taskRows.map((task) => ({
    id: task.id,
    title: task.title,
    kind: task.kind,
    priority: task.priority,
    status: task.status,
    shiftId: task.shiftId,
    sourceShiftId: task.sourceShiftId,
  }));
  const currentShift = getCurrentOrNextShift(shifts, currentDate, currentTime);
  if (!currentShift) return { closedCount: 0 };

  const overdueTaskIds = getOverdueTasks(tasks, shifts, currentShift.id).map(
    (task) => task.id,
  );
  if (overdueTaskIds.length === 0) return { closedCount: 0 };

  const reason =
    "Durch Administration geschlossen: Aufgabe wurde als überfällig geprüft.";
  const closedCount = await prisma.$transaction(async (transaction) => {
    const result = await transaction.taskOccurrence.updateMany({
      where: { id: { in: overdueTaskIds }, status: "OPEN" },
      data: { status: "CLOSED", note: reason },
    });
    if (result.count > 0) {
      await transaction.auditLog.create({
        data: {
          actorId: actor.id,
          action: "OVERDUE_TASKS_CLOSED",
          entityType: "TaskOccurrence",
          entityId: "bulk-overdue",
          metadata: {
            reason,
            taskIds: overdueTaskIds,
            closedCount: result.count,
            currentShiftId: currentShift.id,
          },
        },
      });
    }
    return result.count;
  });
  revalidatePath("/");
  return { closedCount };
}

export async function generateShifts(input: unknown) {
  const actor = await requireUser(true);
  const { startDate, dayCount } = z
    .object({
      startDate: z.string().date(),
      dayCount: z.number().int().min(1).max(60),
    })
    .parse(input);
  const result = await generateShiftRange(startDate, dayCount, actor.id);
  revalidatePath("/");
  return result;
}
