"use client";

import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Bird,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Clock3,
  Feather,
  HeartPulse,
  Home,
  Menu,
  MessageSquareText,
  Plus,
  Settings2,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import {
  startTransition,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import Image from "next/image";
import {
  addShiftHandover,
  changeOwnPassword,
  completeTask as persistTaskCompletion,
  reopenTask as persistTaskReopen,
  updateTaskNote as persistTaskNote,
  updateTaskOccurrence as persistTaskDetails,
  createExtraTask as persistExtraTask,
  closeTask as persistCloseTask,
  closeOverdueTasks as persistCloseOverdueTasks,
  setShiftAssignments as persistShiftAssignments,
  createCareCase as persistCareCase,
  updateCareCase as persistCareCaseUpdate,
  createEmployee,
  createPigeon as persistPigeon,
  createShiftType as persistShiftType,
  createTaskTemplate as persistTaskTemplate,
  updateEmployeeDetails as persistEmployeeUpdate,
  updateShiftType as persistShiftTypeUpdate,
  updateTaskTemplate as persistTaskTemplateUpdate,
  generateShifts,
  leaveShift,
  selfAssignToShift,
  endCareCase as persistEndCareCase,
  setEmployeeActive,
  setEmployeeRole,
  setShiftTypeActive,
  setTaskTemplateActive,
  setPigeonActive,
} from "./actions";
import { generateShiftInstances } from "@/domain/scheduling";
import {
  canManageSettings,
  canSelfAssign,
  getCarryOverInfo,
  getCurrentOrNextShift,
  getOverdueTasks,
  getRelatedOpenTaskIds,
  getStaffingStatus,
  getTasksForShift,
  getUniqueOpenTasks,
  isShiftAvailableForSelfAssignment,
  type ShiftRecord,
  type TaskRecord,
} from "@/domain/operations";
import {
  createInitialData,
  type AppState,
  type CareCaseRecord,
  type HandoverRecord,
  type PigeonRecord,
  type ShiftTypeRecord,
  type TaskTemplateRecord,
  type TeamMember,
} from "@/lib/initial-data";
import { formatDate, formatShortDate, initials, todayKey } from "@/lib/format";
import { compressPhoto } from "@/lib/image-upload";
import DatabaseCarePage from "@/app/care-page";
import AdminAssignmentPanel from "@/app/admin-assignment-panel";
import {
  EmployeeEditControl,
  ShiftTypeEditControl,
  TaskTemplateEditControl,
} from "@/app/admin-edit-controls";

type Page = "home" | "schedule" | "tasks" | "care" | "admin";
type CareCaseInput = {
  pigeonId: string;
  startsOn: string;
  plannedEndOn?: string;
  reason: string;
  careNotes?: string;
  photoDataUrl?: string;
  rules: {
    shiftTypeId: string;
    title: string;
    description?: string;
    startDate: string;
    endDate?: string;
  }[];
};
const STORAGE_KEY = "taubenhaus-browser-state-v1";
const USER_ID = "mira";
const navigation: { id: Page; label: string; icon: typeof Home }[] = [
  { id: "home", label: "Übersicht", icon: Home },
  { id: "schedule", label: "Schichtplan", icon: CalendarDays },
  { id: "tasks", label: "Aufgaben", icon: ClipboardCheck },
  { id: "care", label: "Pflegestation", icon: HeartPulse },
];
const statusText = {
  EMPTY: "Unbesetzt",
  UNDERSTAFFED: "Unterbesetzt",
  COVERED: "Besetzt",
  COMPLETED: "Abgeschlossen",
} as const;

function getShiftTasks(state: AppState, shift: ShiftRecord) {
  const ordered = [...state.shifts].sort((a, b) =>
    `${a.date}-${a.startsAt}`.localeCompare(`${b.date}-${b.startsAt}`),
  );
  return getTasksForShift(state.tasks, ordered, shift.id);
}

function getShiftHandovers(
  state: AppState,
  shift: ShiftRecord,
): HandoverRecord[] {
  const ordered = [...state.shifts].sort((a, b) =>
    `${a.date}-${a.startsAt}`.localeCompare(`${b.date}-${b.startsAt}`),
  );
  const index = ordered.findIndex((entry) => entry.id === shift.id);
  const previousShiftId = index > 0 ? ordered[index - 1].id : undefined;
  return state.handovers.filter(
    (note) => note.shiftId === shift.id || note.shiftId === previousShiftId,
  );
}

function Status({ shift }: { shift: ShiftRecord }) {
  const status = getStaffingStatus(shift);
  return (
    <span className={`status status-${status.toLowerCase()}`}>
      <i />
      {statusText[status]}
    </span>
  );
}

export default function AppShell({
  initialData,
  serverMode = false,
  currentUser,
}: {
  initialData?: AppState;
  serverMode?: boolean;
  currentUser?: TeamMember;
} = {}) {
  const router = useRouter();
  const [state, setState] = useState<AppState>(
    () => initialData ?? createInitialData(),
  );
  const [storageReady, setStorageReady] = useState(false);
  const [page, setPage] = useState<Page>("home");
  const [plannerOffset, setPlannerOffset] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [handoverOpen, setHandoverOpen] = useState(false);
  const [handoverText, setHandoverText] = useState("");
  const [handoverPhoto, setHandoverPhoto] = useState<string | undefined>();
  const [noteOpen, setNoteOpen] = useState<string | null>(null);
  const [staffName, setStaffName] = useState("");
  const [staffPassword, setStaffPassword] = useState("");
  const [toast, setToast] = useState("");

  useEffect(() => {
    if (serverMode) {
      startTransition(() => {
        setState(initialData ?? createInitialData());
        setStorageReady(true);
      });
      return;
    }
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      startTransition(() => {
        if (saved) {
          const defaults = createInitialData();
          const parsed = JSON.parse(saved) as Partial<AppState>;
          setState({
            ...defaults,
            ...parsed,
            shiftTypes: parsed.shiftTypes ?? defaults.shiftTypes,
            taskTemplates: parsed.taskTemplates ?? defaults.taskTemplates,
            pigeons: parsed.pigeons ?? defaults.pigeons,
          });
        }
        setStorageReady(true);
      });
    } catch {
      localStorage.removeItem(STORAGE_KEY);
      startTransition(() => setStorageReady(true));
    }
  }, [initialData, serverMode]);
  useEffect(() => {
    if (!serverMode && storageReady)
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state, serverMode, storageReady]);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const today = todayKey();
  const activeShiftTypeIds = new Set(
    state.shiftTypes.filter((type) => type.active).map((type) => type.id),
  );
  const visibleShifts = state.shifts.filter(
    (shift) =>
      shift.date < today ||
      !shift.shiftTypeId ||
      activeShiftTypeIds.has(shift.shiftTypeId),
  );
  const operationalState = { ...state, shifts: visibleShifts };
  const user =
    currentUser ??
    state.team.find((member) => member.id === USER_ID) ??
    state.team[0];
  const currentTime = `${String(new Date().getHours()).padStart(2, "0")}:${String(new Date().getMinutes()).padStart(2, "0")}`;
  const nextShift = getCurrentOrNextShift(visibleShifts, today, currentTime);
  const todayShifts = visibleShifts.filter((shift) => shift.date === today);
  const openTasks = nextShift
    ? getUniqueOpenTasks(state.tasks, visibleShifts, nextShift.id)
    : [];
  const underfilledCount = todayShifts.filter((shift) =>
    ["EMPTY", "UNDERSTAFFED"].includes(getStaffingStatus(shift)),
  ).length;
  const isAdmin = user ? canManageSettings(user.role) : false;

  const setData = (updater: (current: AppState) => AppState) =>
    setState(updater);
  const runServerMutation = async (
    action: () => Promise<unknown>,
    successMessage: string,
    onSuccess?: () => void,
  ) => {
    try {
      await action();
      onSuccess?.();
      router.refresh();
      setToast(successMessage);
    } catch (error) {
      setToast(
        error instanceof Error
          ? error.message
          : "Änderung konnte nicht gespeichert werden.",
      );
    }
  };
  const completeTask = (id: string) => {
    if (serverMode) {
      const note = state.tasks.find((task) => task.id === id)?.note;
      void runServerMutation(
        () => persistTaskCompletion(id, note),
        "Aufgabe als erledigt markiert",
      );
      return;
    }
    setData((current) => ({
      ...current,
      tasks: current.tasks.map((task) =>
        task.id === id
          ? {
              ...task,
              status: "DONE",
              completedBy: user?.name ?? "Mitarbeiter",
              completedAt: new Date().toISOString(),
            }
          : task,
      ),
    }));
    setToast("Aufgabe als erledigt markiert");
  };
  const reopenTask = (id: string) => {
    if (serverMode) {
      void runServerMutation(
        () => persistTaskReopen(id),
        "Aufgabe wieder geöffnet",
      );
      return;
    }
    setData((current) => ({
      ...current,
      tasks: current.tasks.map((task) =>
        task.id === id
          ? {
              ...task,
              status: "OPEN",
              completedBy: undefined,
              completedAt: undefined,
            }
          : task,
      ),
    }));
    setToast("Aufgabe wieder geöffnet");
  };
  const setTaskNote = (id: string, note: string) =>
    setData((current) => ({
      ...current,
      tasks: current.tasks.map((task) =>
        task.id === id ? { ...task, note } : task,
      ),
    }));
  const saveTaskNote = (id: string) => {
    const note = state.tasks.find((task) => task.id === id)?.note ?? "";
    if (serverMode) {
      void runServerMutation(
        () => persistTaskNote(id, note),
        "Notiz gespeichert",
      );
    } else {
      setToast("Notiz gespeichert");
    }
  };
  const updateTaskDetails = (input: {
    taskId: string;
    title: string;
    description?: string;
    priority: TaskRecord["priority"];
  }) => {
    if (serverMode) {
      void runServerMutation(
        () => persistTaskDetails(input),
        "Aufgabe aktualisiert",
      );
      return;
    }
    setData((current) => ({
      ...current,
      tasks: current.tasks.map((task) =>
        task.id === input.taskId
          ? {
              ...task,
              title: input.title,
              description: input.description,
              priority: input.priority,
            }
          : task,
      ),
    }));
    setToast("Aufgabe aktualisiert");
  };
  const addExtraTask = (input: {
    shiftId: string;
    title: string;
    description?: string;
    priority: TaskRecord["priority"];
  }) => {
    if (serverMode) {
      void runServerMutation(
        () => persistExtraTask(input),
        "Sonderaufgabe angelegt",
      );
      return;
    }
    setData((current) => ({
      ...current,
      tasks: [
        ...current.tasks,
        {
          id: crypto.randomUUID(),
          title: input.title,
          description: input.description,
          kind: "EXTRA",
          priority: input.priority,
          status: "OPEN",
          shiftId: input.shiftId,
          sourceShiftId: input.shiftId,
        },
      ],
    }));
    setToast("Sonderaufgabe angelegt");
  };
  const closeTask = (id: string) => {
    const relatedCount = getRelatedOpenTaskIds(
      state.tasks,
      state.shifts,
      id,
    ).length;
    const successMessage =
      relatedCount > 1
        ? `${relatedCount} offene Vorkommen geschlossen`
        : "Aufgabe geschlossen";
    if (serverMode) {
      void runServerMutation(() => persistCloseTask(id), successMessage);
      return;
    }
    const taskIds = new Set(
      getRelatedOpenTaskIds(state.tasks, state.shifts, id),
    );
    setData((current) => ({
      ...current,
      tasks: current.tasks.map((task) =>
        taskIds.has(task.id)
          ? {
              ...task,
              status: "CLOSED",
              note: "Durch Administration ohne Einzelfallbegründung geschlossen.",
            }
          : task,
      ),
    }));
    setToast(successMessage);
  };
  const closeOverdueTasks = () => {
    const referenceShift = getCurrentOrNextShift(
      state.shifts,
      today,
      currentTime,
    );
    const overdue = referenceShift
      ? getOverdueTasks(state.tasks, state.shifts, referenceShift.id)
      : [];
    if (
      !overdue.length ||
      !window.confirm(
        `${overdue.length} überfällige oder dringende Aufgaben bewusst schließen?`,
      )
    )
      return;
    if (serverMode) {
      void runServerMutation(async () => {
        const result = (await persistCloseOverdueTasks()) as {
          closedCount: number;
        };
        return result;
      }, "Überfällige Aufgaben bewusst geschlossen");
      return;
    }
    const overdueIds = new Set(overdue.map((task) => task.id));
    setData((current) => ({
      ...current,
      tasks: current.tasks.map((task) =>
        overdueIds.has(task.id)
          ? {
              ...task,
              status: "CLOSED",
              note: "Durch Administration geschlossen: Aufgabe wurde als überfällig geprüft.",
            }
          : task,
      ),
    }));
    setToast(`${overdue.length} überfällige Aufgaben bewusst geschlossen`);
  };
  const setAssignments = (shiftId: string, userIds: string[]) => {
    if (serverMode) {
      void runServerMutation(
        () => persistShiftAssignments(shiftId, userIds),
        "Schichtbesetzung gespeichert",
      );
      return;
    }
    const names = new Map(state.team.map((member) => [member.id, member.name]));
    setData((current) => ({
      ...current,
      shifts: current.shifts.map((shift) =>
        shift.id === shiftId
          ? {
              ...shift,
              assignments: userIds.flatMap((userId) =>
                names.has(userId) ? [{ userId, name: names.get(userId)! }] : [],
              ),
            }
          : shift,
      ),
    }));
    setToast("Schichtbesetzung gespeichert");
  };
  const toggleAssignment = (id: string) => {
    const shift = state.shifts.find((item) => item.id === id);
    if (!shift || !user) return;
    const assigned = shift.assignments.some(
      (entry) => entry.userId === user.id,
    );
    if (
      !isShiftAvailableForSelfAssignment(shift, today) ||
      (!assigned && !canSelfAssign(shift, user.id, today))
    ) {
      setToast(
        "Vergangene Schichten sind nicht mehr für eine Änderung verfügbar.",
      );
      return;
    }
    if (serverMode) {
      void runServerMutation(
        () => (assigned ? leaveShift(id) : selfAssignToShift(id)),
        assigned
          ? "Austragung gespeichert"
          : "Du bist für die Schicht eingetragen",
      );
      return;
    }
    setData((current) => ({
      ...current,
      shifts: current.shifts.map((item) =>
        item.id !== id
          ? item
          : {
              ...item,
              assignments: assigned
                ? item.assignments.filter((entry) => entry.userId !== user.id)
                : [...item.assignments, { userId: user.id, name: user.name }],
            },
      ),
    }));
    setToast(
      assigned
        ? "Austragung gespeichert"
        : "Du bist für die Schicht eingetragen",
    );
  };
  const saveHandover = (shiftId: string) => {
    const text = handoverText.trim();
    if (!text || !user) return;
    if (serverMode) {
      void runServerMutation(
        () => addShiftHandover(shiftId, text, handoverPhoto),
        "Übergabe gespeichert",
        () => {
          setHandoverText("");
          setHandoverPhoto(undefined);
          setHandoverOpen(false);
        },
      );
      return;
    }
    const note: HandoverRecord = {
      id: crypto.randomUUID(),
      shiftId,
      text,
      author: user.name,
      createdAt: new Date().toISOString(),
      photoDataUrl: handoverPhoto,
    };
    setData((current) => ({
      ...current,
      handovers: [note, ...current.handovers],
    }));
    setHandoverText("");
    setHandoverPhoto(undefined);
    setHandoverOpen(false);
    setToast("Übergabe gespeichert");
  };
  const addStaff = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = staffName.trim();
    if (name.length < 2) return;
    if (serverMode) {
      void runServerMutation(
        () => createEmployee({ name, password: staffPassword }),
        "Mitarbeiter hinzugefügt",
        () => {
          setStaffName("");
          setStaffPassword("");
        },
      );
      return;
    }
    const person: TeamMember = {
      id: crypto.randomUUID(),
      name,
      role: "STAFF",
      active: true,
      initials: initials(name),
    };
    setData((current) => ({ ...current, team: [...current.team, person] }));
    setStaffName("");
    setToast("Mitarbeiter hinzugefügt");
  };
  const toggleMember = (id: string) => {
    const member = state.team.find((entry) => entry.id === id);
    if (!member) return;
    if (serverMode) {
      void runServerMutation(
        () => setEmployeeActive(id, !member.active),
        "Mitarbeiterstatus aktualisiert",
      );
      return;
    }
    setData((current) => ({
      ...current,
      team: current.team.map((entry) =>
        entry.id === id ? { ...entry, active: !entry.active } : entry,
      ),
    }));
  };
  const updateEmployee = (id: string, name: string) => {
    if (serverMode) {
      void runServerMutation(
        () => persistEmployeeUpdate({ userId: id, name }),
        "Benutzername gespeichert",
      );
      return;
    }
    setData((current) => ({
      ...current,
      team: current.team.map((member) =>
        member.id === id
          ? { ...member, name, initials: initials(name) }
          : member,
      ),
    }));
    setToast("Mitarbeiterdaten gespeichert");
  };
  const changeMemberRole = (id: string) => {
    const member = state.team.find((entry) => entry.id === id);
    if (!member) return;
    const role = member.role === "ADMIN" ? "STAFF" : "ADMIN";
    if (serverMode) {
      void runServerMutation(
        () => setEmployeeRole(id, role),
        "Mitarbeiterrolle aktualisiert",
      );
      return;
    }
    setData((current) => ({
      ...current,
      team: current.team.map((entry) =>
        entry.id === id ? { ...entry, role } : entry,
      ),
    }));
  };
  const addShiftType = (input: Omit<ShiftTypeRecord, "id" | "active">) => {
    if (serverMode) {
      void runServerMutation(async () => {
        await persistShiftType(input);
        await generateShifts({ startDate: today, dayCount: 30 });
      }, "Schichtart angelegt und kommende Schichten erzeugt");
      return;
    }
    const type: ShiftTypeRecord = {
      ...input,
      id: crypto.randomUUID(),
      active: true,
    };
    const futureShifts = generateShiftInstances(today, 30, [type]).map(
      (shift) => ({
        id: shift.shiftId,
        shiftTypeId: type.id,
        date: shift.date,
        typeName: type.name,
        startsAt: type.startsAt,
        endsAt: type.endsAt,
        minimumStaff: type.minimumStaff,
        assignments: [],
      }),
    );
    setData((current) => ({
      ...current,
      shiftTypes: [...current.shiftTypes, type],
      shifts: [...current.shifts, ...futureShifts],
    }));
    setToast("Schichtart angelegt");
  };
  const toggleShiftType = (id: string) => {
    const shiftType = state.shiftTypes.find((type) => type.id === id);
    if (!shiftType) return;
    if (serverMode) {
      void runServerMutation(
        () => setShiftTypeActive(id, !shiftType.active),
        "Schichtartstatus aktualisiert",
      );
      return;
    }
    setData((current) => ({
      ...current,
      shiftTypes: current.shiftTypes.map((type) =>
        type.id === id ? { ...type, active: !type.active } : type,
      ),
    }));
  };
  const updateShiftType = (input: ShiftTypeRecord) => {
    if (serverMode) {
      void runServerMutation(
        () => persistShiftTypeUpdate(input),
        "Schichtart aktualisiert und zukünftige Schichten ergänzt",
      );
      return;
    }
    setData((current) => ({
      ...current,
      shiftTypes: current.shiftTypes.map((type) =>
        type.id === input.id ? input : type,
      ),
      shifts: current.shifts.map((shift) =>
        shift.shiftTypeId === input.id && shift.date >= today
          ? {
              ...shift,
              typeName: input.name,
              startsAt: input.startsAt,
              endsAt: input.endsAt,
              minimumStaff: input.minimumStaff,
            }
          : shift,
      ),
    }));
    setToast("Schichtart aktualisiert");
  };
  const addTaskTemplate = (
    input: Omit<TaskTemplateRecord, "id" | "active">,
  ) => {
    if (serverMode) {
      void runServerMutation(async () => {
        await persistTaskTemplate(input);
        await generateShifts({ startDate: today, dayCount: 30 });
      }, "Vorlage gespeichert und kommende Aufgaben erzeugt");
      return;
    }
    const template: TaskTemplateRecord = {
      ...input,
      id: crypto.randomUUID(),
      active: true,
    };
    const occurrences = state.shifts
      .filter((shift) => {
        if (
          shift.date < today ||
          !input.shiftTypeIds.includes(shift.shiftTypeId ?? "")
        )
          return false;
        return (
          input.weekdays.length === 0 ||
          input.weekdays.includes(new Date(`${shift.date}T12:00:00`).getDay())
        );
      })
      .map((shift) => ({
        id: `${template.id}:${shift.id}`,
        title: template.title,
        description: template.description,
        kind: "STANDARD" as const,
        priority: template.priority,
        status: "OPEN" as const,
        shiftId: shift.id,
        sourceShiftId: shift.id,
      }));
    setData((current) => ({
      ...current,
      taskTemplates: [...current.taskTemplates, template],
      tasks: [...current.tasks, ...occurrences],
    }));
    setToast("Vorlage gespeichert");
  };
  const toggleTaskTemplate = (id: string) => {
    const template = state.taskTemplates.find((entry) => entry.id === id);
    if (!template) return;
    if (serverMode) {
      void runServerMutation(
        () => setTaskTemplateActive(id, !template.active),
        "Vorlagenstatus aktualisiert",
      );
      return;
    }
    setData((current) => ({
      ...current,
      taskTemplates: current.taskTemplates.map((entry) =>
        entry.id === id ? { ...entry, active: !entry.active } : entry,
      ),
    }));
  };
  const updateTaskTemplate = (input: TaskTemplateRecord) => {
    if (serverMode) {
      void runServerMutation(
        () => persistTaskTemplateUpdate(input),
        "Vorlage aktualisiert; vorhandene Aufgaben bleiben unverändert",
      );
      return;
    }
    setData((current) => ({
      ...current,
      taskTemplates: current.taskTemplates.map((template) =>
        template.id === input.id ? input : template,
      ),
    }));
    setToast("Vorlage aktualisiert");
  };
  const addCareCase = (input: CareCaseInput) => {
    if (serverMode) {
      const startDate = input.startsOn > today ? input.startsOn : today;
      const dayCount = input.plannedEndOn
        ? Math.max(
            1,
            Math.min(
              60,
              Math.floor(
                (new Date(`${input.plannedEndOn}T12:00:00`).getTime() -
                  new Date(`${startDate}T12:00:00`).getTime()) /
                  86_400_000,
              ) + 1,
            ),
          )
        : 30;
      void runServerMutation(async () => {
        await persistCareCase(input);
        await generateShifts({ startDate, dayCount });
      }, "Pflegefall angelegt und Pflegeaufgaben erzeugt");
      return;
    }
    const pigeon = state.pigeons.find((entry) => entry.id === input.pigeonId);
    if (!pigeon) return;
    const careCaseId = crypto.randomUUID();
    const careCase: CareCaseRecord = {
      id: careCaseId,
      pigeon: pigeon.name,
      ringNumber: pigeon.ringNumber ?? "Nicht hinterlegt",
      startedAt: input.startsOn,
      endsAt: input.plannedEndOn,
      status: "ACTIVE",
      reason: input.reason,
      careNotes: input.careNotes ?? "",
      careTasks: input.rules.map(
        (rule) =>
          `${rule.title} · ${state.shiftTypes.find((type) => type.id === rule.shiftTypeId)?.name ?? "Schicht"}`,
      ),
      photoDataUrl: input.photoDataUrl,
    };
    const tasks = state.shifts
      .filter(
        (shift) =>
          shift.date >= input.startsOn &&
          (!input.plannedEndOn || shift.date <= input.plannedEndOn) &&
          input.rules.some((rule) => rule.shiftTypeId === shift.shiftTypeId),
      )
      .flatMap((shift) =>
        input.rules
          .filter((rule) => rule.shiftTypeId === shift.shiftTypeId)
          .map((rule) => ({
            id: `${rule.title}:${shift.id}:${careCaseId}`,
            title: rule.title,
            description: rule.description,
            kind: "CARE" as const,
            priority: "HIGH" as const,
            status: "OPEN" as const,
            shiftId: shift.id,
            sourceShiftId: shift.id,
            pigeon: `${pigeon.name}${pigeon.ringNumber ? ` · Ring ${pigeon.ringNumber}` : ""}`,
            careCaseId,
          })),
      );
    setData((current) => ({
      ...current,
      careCases: [careCase, ...current.careCases],
      tasks: [...current.tasks, ...tasks],
    }));
    setToast("Pflegefall angelegt");
  };
  const finishCareCase = (id: string) => {
    if (serverMode) {
      void runServerMutation(
        () => persistEndCareCase(id),
        "Pflegefall beendet",
      );
      return;
    }
    setData((current) => ({
      ...current,
      careCases: current.careCases.map((careCase) =>
        careCase.id === id ? { ...careCase, status: "ENDED" } : careCase,
      ),
      tasks: current.tasks.map((task) =>
        task.careCaseId === id &&
        task.status === "OPEN" &&
        (current.shifts.find((shift) => shift.id === task.shiftId)?.date ??
          "") > today
          ? {
              ...task,
              status: "CLOSED",
              note: "Pflegefall beendet; zukünftige Pflegeaufgabe entfällt.",
            }
          : task,
      ),
    }));
    setToast("Pflegefall beendet");
  };
  const updateCareCaseDetails = (input: {
    careCaseId: string;
    reason: string;
    careNotes?: string;
    plannedEndOn?: string;
  }) => {
    if (serverMode) {
      void runServerMutation(
        () => persistCareCaseUpdate(input),
        "Pflegefall aktualisiert",
      );
      return;
    }
    setData((current) => ({
      ...current,
      careCases: current.careCases.map((careCase) =>
        careCase.id === input.careCaseId
          ? {
              ...careCase,
              reason: input.reason,
              careNotes: input.careNotes ?? "",
              endsAt: input.plannedEndOn,
            }
          : careCase,
      ),
      tasks: input.plannedEndOn
        ? current.tasks.map((task) =>
            task.careCaseId === input.careCaseId &&
            task.status === "OPEN" &&
            (current.shifts.find((shift) => shift.id === task.shiftId)?.date ??
              "") > input.plannedEndOn!
              ? {
                  ...task,
                  status: "CLOSED",
                  note: "Pflegefall-Ende wurde vorgezogen.",
                }
              : task,
          )
        : current.tasks,
    }));
    setToast("Pflegefall aktualisiert");
  };
  const addPigeon = (input: { name: string; ringNumber?: string }) => {
    if (serverMode) {
      void runServerMutation(() => persistPigeon(input), "Taube hinzugefügt");
      return;
    }
    const pigeon: PigeonRecord = {
      ...input,
      id: crypto.randomUUID(),
      active: true,
    };
    setData((current) => ({
      ...current,
      pigeons: [...current.pigeons, pigeon],
    }));
    setToast("Taube hinzugefügt");
  };
  const togglePigeon = (id: string) => {
    const pigeon = state.pigeons.find((entry) => entry.id === id);
    if (!pigeon) return;
    if (serverMode) {
      void runServerMutation(
        () => setPigeonActive(id, !pigeon.active),
        "Taubenstatus aktualisiert",
      );
      return;
    }
    setData((current) => ({
      ...current,
      pigeons: current.pigeons.map((entry) =>
        entry.id === id ? { ...entry, active: !entry.active } : entry,
      ),
    }));
  };

  const changePassword = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    void runServerMutation(
      () =>
        changeOwnPassword({
          currentPassword: String(data.get("currentPassword") ?? ""),
          newPassword: String(data.get("newPassword") ?? ""),
        }),
      "Passwort geändert",
      () => {
        form.reset();
        form.closest("details")?.removeAttribute("open");
      },
    );
  };

  const dayGroups = useMemo(() => {
    const start = new Date();
    start.setDate(start.getDate() + plannerOffset);
    const from = todayKey(start);
    const end = new Date(
      start.getFullYear(),
      start.getMonth(),
      start.getDate() + 15,
    );
    const to = todayKey(end);
    const grouped = new Map<string, ShiftRecord[]>();
    visibleShifts
      .filter((shift) => shift.date >= from && shift.date < to)
      .forEach((shift) =>
        grouped.set(shift.date, [...(grouped.get(shift.date) ?? []), shift]),
      );
    return [...grouped.entries()];
  }, [plannerOffset, visibleShifts]);

  const content =
    page === "schedule" ? (
      <>
        <SchedulePage
          state={operationalState}
          groups={dayGroups}
          today={today}
          offset={plannerOffset}
          currentUserId={user?.id ?? USER_ID}
          isAdmin={isAdmin}
          onOffset={(days) => setPlannerOffset((value) => value + days)}
          onAssign={toggleAssignment}
          onComplete={completeTask}
          onReopen={reopenTask}
        />
        {isAdmin && (
          <AdminAssignmentPanel
            groups={dayGroups}
            team={state.team}
            onSave={setAssignments}
          />
        )}
      </>
    ) : page === "tasks" ? (
      <TasksPage
        state={operationalState}
        isAdmin={isAdmin}
        currentShiftId={nextShift?.id ?? ""}
        onComplete={completeTask}
        onSaveNote={saveTaskNote}
        onEditTask={updateTaskDetails}
        onCreateExtraTask={addExtraTask}
        onCloseTask={closeTask}
        onCloseOverdueTasks={closeOverdueTasks}
        noteOpen={noteOpen}
        setNoteOpen={setNoteOpen}
        setTaskNote={setTaskNote}
      />
    ) : page === "care" ? (
      <DatabaseCarePage
        state={state}
        isAdmin={isAdmin}
        onCreate={addCareCase}
        onUpdate={updateCareCaseDetails}
        onEnd={finishCareCase}
        onPhotoError={setToast}
      />
    ) : page === "admin" && isAdmin ? (
      <AdminPage
        state={state}
        staffName={staffName}
        setStaffName={setStaffName}
        staffPassword={staffPassword}
        setStaffPassword={setStaffPassword}
        serverMode={serverMode}
        currentUserId={user?.id ?? USER_ID}
        onAdd={addStaff}
        onToggle={toggleMember}
        onRoleChange={changeMemberRole}
        onUpdateEmployee={updateEmployee}
        onAddShiftType={addShiftType}
        onUpdateShiftType={updateShiftType}
        onToggleShiftType={toggleShiftType}
        onAddTemplate={addTaskTemplate}
        onUpdateTemplate={updateTaskTemplate}
        onToggleTemplate={toggleTaskTemplate}
        onAddPigeon={addPigeon}
        onTogglePigeon={togglePigeon}
      />
    ) : (
      <DashboardPage
        state={operationalState}
        today={today}
        todayShifts={todayShifts}
        nextShift={nextShift}
        openTasks={openTasks}
        underfilled={underfilledCount}
        currentUserId={user?.id ?? USER_ID}
        currentUserName={user?.name ?? "Mitarbeiter"}
        onNavigate={setPage}
        onAssign={toggleAssignment}
        onComplete={completeTask}
        onSaveNote={saveTaskNote}
        noteOpen={noteOpen}
        setNoteOpen={setNoteOpen}
        setTaskNote={setTaskNote}
        handoverOpen={handoverOpen}
        setHandoverOpen={setHandoverOpen}
        handoverText={handoverText}
        setHandoverText={setHandoverText}
        handoverPhoto={handoverPhoto}
        setHandoverPhoto={setHandoverPhoto}
        onPhotoError={setToast}
        onHandover={saveHandover}
      />
    );
  const title =
    navigation.find((item) => item.id === page)?.label ?? "Administration";

  return (
    <div className="app-frame">
      <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
        <button className="brand" onClick={() => setPage("home")}>
          <span className="brand-mark">
            <Bird size={24} />
          </span>
          <span>
            <strong>taubenhaus</strong>
            <small>PFLEGE AM SÜDKREUZ</small>
          </span>
        </button>
        <div className="sidebar-label">ARBEITSBEREICH</div>
        <nav className="side-nav" aria-label="Hauptnavigation">
          {navigation.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`nav-item ${page === id ? "nav-active" : ""}`}
              onClick={() => {
                setPage(id);
                setMenuOpen(false);
              }}
            >
              <Icon size={19} />
              <span>{label}</span>
              {id === "tasks" && openTasks.length > 0 && (
                <i className="nav-count">{openTasks.length}</i>
              )}
            </button>
          ))}
        </nav>
        {isAdmin && (
          <>
            <div className="sidebar-label sidebar-spaced">VERWALTUNG</div>
            <button
              className={`nav-item ${page === "admin" ? "nav-active" : ""}`}
              onClick={() => {
                setPage("admin");
                setMenuOpen(false);
              }}
            >
              <Settings2 size={19} />
              <span>Administration</span>
            </button>
          </>
        )}
        <div className="sidebar-bottom">
          <div className="profile-row">
            <span className="avatar avatar-sage">{user?.initials ?? "MP"}</span>
            <span className="profile-copy">
              <strong>{user?.name ?? "Mitarbeiter"}</strong>
              <small>{isAdmin ? "Administratorin" : "Mitarbeiter"}</small>
            </span>
          </div>
        </div>
      </aside>
      {menuOpen && (
        <button
          className="mobile-scrim"
          aria-label="Menü schließen"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <main className="main-area">
        <header className="topbar">
          <button
            className="mobile-menu-button"
            aria-label="Menü öffnen"
            onClick={() => setMenuOpen(true)}
          >
            <Menu size={21} />
          </button>
          <div className="breadcrumb">
            <span>Taubenhaus</span>
            <ChevronRight size={14} />
            <strong>{title}</strong>
          </div>
          <div className="topbar-right">
            <span className="local-save">
              <i />
              {serverMode
                ? "Mit PostgreSQL verbunden"
                : "Auf diesem Gerät gespeichert"}
            </span>
            <span className="topbar-date">
              <CalendarDays size={15} />
              {formatDate(today)}
            </span>
            {serverMode ? (
              <details className="profile-menu header-profile-menu">
                <summary aria-label="Kontoeinstellungen">
                  <span className="avatar avatar-small avatar-sage">
                    {user?.initials ?? "MP"}
                  </span>
                  <ChevronDown size={14} />
                </summary>
                <div className="profile-menu-panel">
                  <div className="profile-menu-heading">
                    <strong>{user?.name ?? "Mitarbeiter"}</strong>
                    <small>{isAdmin ? "Administrator" : "Mitarbeiter"}</small>
                  </div>
                  <form className="password-form" onSubmit={changePassword}>
                    <strong>Passwort ändern</strong>
                    <label>
                      Aktuelles Passwort
                      <input
                        name="currentPassword"
                        type="password"
                        required
                        autoComplete="current-password"
                      />
                    </label>
                    <label>
                      Neues Passwort
                      <input
                        name="newPassword"
                        type="password"
                        required
                        minLength={4}
                        maxLength={200}
                        autoComplete="new-password"
                      />
                    </label>
                    <button className="button button-primary">Speichern</button>
                  </form>
                  <button
                    className="button button-secondary button-full"
                    onClick={() => void signOut({ callbackUrl: "/login" })}
                  >
                    Abmelden
                  </button>
                </div>
              </details>
            ) : (
              <span className="avatar avatar-small avatar-sage">
                {user?.initials ?? "MP"}
              </span>
            )}
          </div>
        </header>
        <div className="page-content" key={page}>
          {content}
        </div>
      </main>
      <nav className="mobile-bottom-nav" aria-label="Mobile Navigation">
        {navigation.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            className={page === id ? "mobile-nav-active" : ""}
            onClick={() => setPage(id)}
          >
            <Icon size={19} />
            <span>
              {id === "home" ? "Heute" : id === "schedule" ? "Plan" : label}
            </span>
          </button>
        ))}
      </nav>
      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 size={18} />
          {toast}
        </div>
      )}
    </div>
  );
}

function Heading({
  eyebrow,
  title,
  action,
}: {
  eyebrow: string;
  title: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
      </div>
      {action && <div className="heading-action">{action}</div>}
    </div>
  );
}
function Metric({
  icon,
  label,
  value,
  tone,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  tone: string;
  onClick: () => void;
}) {
  return (
    <button className="metric-card" onClick={onClick}>
      <span className={`metric-icon metric-${tone}`}>{icon}</span>
      <span className="metric-label">{label}</span>
      <strong className="metric-value">{value}</strong>
      <ArrowRight className="metric-link-icon" size={14} />
    </button>
  );
}
function DashboardPage(props: {
  state: AppState;
  today: string;
  todayShifts: ShiftRecord[];
  nextShift?: ShiftRecord;
  openTasks: TaskRecord[];
  underfilled: number;
  currentUserId: string;
  currentUserName: string;
  onNavigate: (page: Page) => void;
  onAssign: (id: string) => void;
  onComplete: (id: string) => void;
  onSaveNote: (id: string) => void;
  noteOpen: string | null;
  setNoteOpen: (id: string | null) => void;
  setTaskNote: (id: string, note: string) => void;
  handoverOpen: boolean;
  setHandoverOpen: (open: boolean) => void;
  handoverText: string;
  setHandoverText: (value: string) => void;
  onHandover: (shiftId: string) => void;
  handoverPhoto?: string;
  setHandoverPhoto: (value: string | undefined) => void;
  onPhotoError: (message: string) => void;
}) {
  const { state, today, todayShifts, nextShift, openTasks, underfilled } =
    props;
  const urgent = openTasks
    .filter((task) => task.priority === "URGENT" || task.priority === "HIGH")
    .slice(0, 3);
  const displayedTasks = urgent.length ? urgent : openTasks.slice(0, 3);
  const notes = nextShift
    ? getShiftHandovers(state, nextShift).slice(-2).reverse()
    : state.handovers
        .filter((note) =>
          todayShifts.some((shift) => shift.id === note.shiftId),
        )
        .slice(0, 2);
  const activeCare = state.careCases.filter(
    (care) => care.status === "ACTIVE",
  ).length;
  const assigned =
    nextShift?.assignments.some(
      (person) => person.userId === props.currentUserId,
    ) ?? false;
  const weekday = new Date(`${today}T12:00:00`)
    .toLocaleDateString("de-DE", { weekday: "long" })
    .toUpperCase();
  return (
    <>
      <Heading
        eyebrow={`${weekday} · DEIN ARBEITSTAG`}
        title={`Schön, dass du da bist, ${props.currentUserName.split(" ")[0]}`}
        action={
          <button
            className="button button-secondary"
            onClick={() => props.onNavigate("schedule")}
          >
            <CalendarDays size={16} />
            Schichtplan öffnen
          </button>
        }
      />
      <section className="metric-grid">
        <Metric
          icon={<ClipboardList size={18} />}
          label="Offene Aufgaben"
          value={String(openTasks.length).padStart(2, "0")}
          tone="sage"
          onClick={() => props.onNavigate("tasks")}
        />
        <Metric
          icon={<AlertTriangle size={18} />}
          label="Besetzung heute"
          value={underfilled ? `${underfilled} offen` : "Gut"}
          tone={underfilled ? "amber" : "sage"}
          onClick={() => props.onNavigate("schedule")}
        />
        <Metric
          icon={<HeartPulse size={18} />}
          label="Aktive Pflegefälle"
          value={String(activeCare).padStart(2, "0")}
          tone="rose"
          onClick={() => props.onNavigate("care")}
        />
        <Metric
          icon={<MessageSquareText size={18} />}
          label="Übergaben"
          value={String(notes.length).padStart(2, "0")}
          tone="blue"
          onClick={() => props.onNavigate("schedule")}
        />
      </section>
      <div className="dashboard-grid">
        <div className="dashboard-main-column">
          <section className="panel next-shift-panel">
            <div className="panel-heading">
              <div>
                <div className="eyebrow">ALS NÄCHSTES</div>
                <h2>Deine nächste Schicht</h2>
              </div>
              <span className="today-pill">
                {nextShift?.date === today
                  ? "Heute"
                  : nextShift
                    ? formatShortDate(nextShift.date)
                    : "Heute"}
              </span>
            </div>
            {nextShift ? (
              <>
                <div className="next-shift-content">
                  <span className="large-clock">
                    <Clock3 size={19} />
                  </span>
                  <span className="next-shift-time">
                    <strong>
                      {nextShift.startsAt}–{nextShift.endsAt}
                    </strong>
                    <small>{nextShift.typeName}</small>
                  </span>
                  <span className="next-shift-staff">
                    {nextShift.assignments.length
                      ? nextShift.assignments
                          .map((person) => person.name.split(" ")[0])
                          .join(", ")
                      : "Noch niemand eingetragen"}
                  </span>
                </div>
                <div className="shift-meta-row">
                  <Status shift={nextShift} />
                  <span>
                    {nextShift.assignments.length} / {nextShift.minimumStaff}{" "}
                    Personen
                  </span>
                </div>
                <button
                  className={`button ${assigned ? "button-joined" : "button-primary"}`}
                  onClick={() => props.onAssign(nextShift.id)}
                >
                  {assigned ? (
                    <>
                      <Check size={16} />
                      Eingetragen · austragen
                    </>
                  ) : (
                    <>
                      <Plus size={16} />
                      Für Schicht eintragen
                    </>
                  )}
                </button>
              </>
            ) : (
              <Empty title="Heute keine Schichten geplant" />
            )}
          </section>
          <section className="panel">
            <div className="panel-heading">
              <div>
                <div className="eyebrow">BITTE NICHT ÜBERSEHEN</div>
                <h2>Offen & wichtig</h2>
              </div>
              <button
                className="text-link"
                onClick={() => props.onNavigate("tasks")}
              >
                Alle Aufgaben <ArrowRight size={15} />
              </button>
            </div>
            {displayedTasks.length ? (
              <div className="task-list">
                {displayedTasks.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    shifts={state.shifts}
                    currentShiftId={nextShift?.id}
                    compact
                    onComplete={props.onComplete}
                    onSaveNote={props.onSaveNote}
                    noteOpen={props.noteOpen === task.id}
                    onNoteToggle={() =>
                      props.setNoteOpen(
                        props.noteOpen === task.id ? null : task.id,
                      )
                    }
                    onNoteChange={(value) => props.setTaskNote(task.id, value)}
                  />
                ))}
              </div>
            ) : (
              <Empty title="Alles erledigt" />
            )}
          </section>
        </div>
        <div className="dashboard-side-column">
          <section className="panel">
            <div className="panel-heading">
              <div>
                <div className="eyebrow">HEUTE</div>
                <h2>Schichtbesetzung</h2>
              </div>
              <button
                className="icon-button subtle"
                aria-label="Schichtplan öffnen"
                onClick={() => props.onNavigate("schedule")}
              >
                <ArrowRight size={17} />
              </button>
            </div>
            <div className="today-shift-list">
              {todayShifts.map((shift) => (
                <div key={shift.id} className="today-shift-row">
                  <span className="mini-time">{shift.startsAt}</span>
                  <span className="today-shift-name">
                    <strong>{shift.typeName}</strong>
                    <small>
                      {shift.assignments.length
                        ? shift.assignments
                            .map((person) => person.name.split(" ")[0])
                            .join(", ")
                        : "Noch offen"}
                    </small>
                  </span>
                  <span className="tiny-count">
                    {shift.assignments.length}/{shift.minimumStaff}
                  </span>
                </div>
              ))}
            </div>
            <button
              className="button button-full button-soft"
              onClick={() => props.onNavigate("schedule")}
            >
              Die nächsten 15 Tage <ArrowRight size={15} />
            </button>
          </section>
          <section className="handover-panel">
            <div className="panel-heading">
              <div>
                <div className="eyebrow">HEUTE</div>
                <h2>Übergaben</h2>
              </div>
              <span className="handover-symbol">
                <MessageSquareText size={17} />
              </span>
            </div>
            {notes.length
              ? notes.map((note) => (
                  <div className="handover-note" key={note.id}>
                    <p>„{note.text}“</p>
                    {note.photoDataUrl && (
                      <Image
                        className="handover-photo"
                        src={note.photoDataUrl}
                        alt="Foto zur Schichtübergabe"
                        width={640}
                        height={480}
                        unoptimized
                      />
                    )}
                    <small>
                      {note.author} ·{" "}
                      {new Date(note.createdAt).toLocaleTimeString("de-DE", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </small>
                  </div>
                ))
              : null}
            {props.handoverOpen ? (
              <form
                className="handover-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (nextShift) props.onHandover(nextShift.id);
                }}
              >
                <label htmlFor="handover">
                  Was soll die nächste Schicht wissen?
                </label>
                <textarea
                  id="handover"
                  rows={3}
                  maxLength={500}
                  required
                  value={props.handoverText}
                  onChange={(event) =>
                    props.setHandoverText(event.target.value)
                  }
                  placeholder="Kurze, hilfreiche Information …"
                />
                <label className="photo-upload-label" htmlFor="handover-photo">
                  Foto hinzufügen (optional)
                </label>
                <input
                  id="handover-photo"
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file)
                      void compressPhoto(file)
                        .then(props.setHandoverPhoto)
                        .catch((error: unknown) =>
                          props.onPhotoError(
                            error instanceof Error
                              ? error.message
                              : "Foto konnte nicht geladen werden.",
                          ),
                        );
                  }}
                />
                {props.handoverPhoto && (
                  <div className="photo-preview">
                    <Image
                      src={props.handoverPhoto}
                      alt="Vorschau des Übergabefotos"
                      width={640}
                      height={480}
                      unoptimized
                    />
                    <button
                      type="button"
                      className="table-action"
                      onClick={() => props.setHandoverPhoto(undefined)}
                    >
                      Foto entfernen
                    </button>
                  </div>
                )}
                <div className="form-actions">
                  <button
                    type="button"
                    className="button button-ghost"
                    onClick={() => {
                      props.setHandoverOpen(false);
                      props.setHandoverPhoto(undefined);
                    }}
                  >
                    Abbrechen
                  </button>
                  <button type="submit" className="button button-primary">
                    Speichern
                  </button>
                </div>
              </form>
            ) : (
              <button
                className="button button-full button-outline"
                onClick={() => props.setHandoverOpen(true)}
              >
                <Plus size={16} />
                Übergabe notieren
              </button>
            )}
          </section>
        </div>
      </div>
      {activeCare > 0 && (
        <section className="care-banner">
          <span>
            <Feather size={21} />
          </span>
          <div>
            <strong>{activeCare} aktive Pflegefälle</strong>
          </div>
          <button
            className="button button-secondary"
            onClick={() => props.onNavigate("care")}
          >
            Pflegefälle <ArrowRight size={15} />
          </button>
        </section>
      )}
    </>
  );
}
function TaskRow({
  task,
  shifts,
  currentShiftId,
  onComplete,
  onSaveNote,
  onEditTask,
  onCloseTask,
  canEdit = false,
  canClose = false,
  compact = false,
  noteOpen,
  onNoteToggle,
  onNoteChange,
}: {
  task: TaskRecord;
  shifts: ShiftRecord[];
  currentShiftId?: string;
  onComplete: (id: string) => void;
  onSaveNote: (id: string) => void;
  onEditTask?: (input: {
    taskId: string;
    title: string;
    description?: string;
    priority: TaskRecord["priority"];
  }) => void;
  canEdit?: boolean;
  onCloseTask?: (id: string) => void;
  canClose?: boolean;
  compact?: boolean;
  noteOpen: boolean;
  onNoteToggle: () => void;
  onNoteChange: (value: string) => void;
}) {
  const carry = currentShiftId
    ? getCarryOverInfo(task, shifts, currentShiftId)
    : null;
  const [mobileDetailsOpen, setMobileDetailsOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description ?? "");
  const [priority, setPriority] = useState(task.priority);
  return (
    <div
      className={`task-row ${carry?.isCritical ? "task-row-critical" : ""} ${compact ? "task-row-compact" : ""}`}
    >
      {task.status === "OPEN" ? (
        <button
          className="task-check"
          aria-label={`${task.title} erledigen`}
          onClick={() => onComplete(task.id)}
        >
          <Check size={15} />
        </button>
      ) : (
        <span className="task-check task-check-done">
          <Check size={15} />
        </span>
      )}
      <div className="task-row-content">
        <div className="task-title-line">
          <strong>{task.title}</strong>
          {task.kind === "CARE" && (
            <span className="task-kind kind-care">Pflege</span>
          )}
          {task.kind === "EXTRA" && (
            <span className="task-kind kind-extra">Zusatz</span>
          )}
          {task.status === "CLOSED" && (
            <span className="task-kind kind-extra">Geschlossen</span>
          )}
          {task.priority === "URGENT" && (
            <AlertCircle size={15} className="urgent-icon" />
          )}
        </div>
        {compact && carry && (
          <div className="task-footline">
            <span
              className={`carry-label ${carry.isCritical ? "carry-critical" : ""}`}
            >
              <AlertCircle size={13} />
              {carry.label}
            </span>
          </div>
        )}
        {!compact && carry && (
          <span
            className={`task-mobile-age ${carry.isCritical ? "carry-critical" : ""}`}
          >
            {carry.shiftsOpen}{" "}
            {carry.shiftsOpen === 1 ? "Schicht" : "Schichten"} offen
          </span>
        )}
        {!compact && (
          <button
            type="button"
            className="task-mobile-details"
            aria-expanded={mobileDetailsOpen}
            onClick={() => setMobileDetailsOpen((open) => !open)}
          >
            {mobileDetailsOpen ? "Weniger" : "Details"}
            <ChevronDown size={15} />
          </button>
        )}
        {!compact && (
          <div
            className={`task-secondary ${mobileDetailsOpen ? "task-secondary-open" : ""}`}
          >
            {task.description && <p>{task.description}</p>}
            <div className="task-footline">
              {carry && (
                <span
                  className={`carry-label ${carry.isCritical ? "carry-critical" : ""}`}
                >
                  <AlertCircle size={13} />
                  {carry.label} · {carry.shiftsOpen}{" "}
                  {carry.shiftsOpen === 1 ? "Schicht" : "Schichten"}
                </span>
              )}
              {task.pigeon && (
                <span className="task-pigeon">
                  <Feather size={13} />
                  {task.pigeon}
                </span>
              )}
              {task.status !== "CLOSED" && (
                <button className="task-note-trigger" onClick={onNoteToggle}>
                  {task.note ? "Notiz ansehen/bearbeiten" : "+ Notiz"}
                </button>
              )}
            </div>
            {task.completedBy && (
              <small className="task-completion-meta">
                Erledigt von {task.completedBy}
                {task.completedAt
                  ? ` · ${new Date(task.completedAt).toLocaleString("de-DE")}`
                  : ""}
              </small>
            )}
            {task.note && !noteOpen && (
              <p className="task-saved-note">Notiz: {task.note}</p>
            )}
            {noteOpen && (
              <div className="task-note-editor">
                <textarea
                  className="task-note-input"
                  aria-label={`Notiz zu ${task.title}`}
                  value={task.note ?? ""}
                  onChange={(event) => onNoteChange(event.target.value)}
                  maxLength={500}
                  rows={2}
                  placeholder="Optionale Notiz …"
                />
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => onSaveNote(task.id)}
                >
                  Notiz speichern
                </button>
              </div>
            )}
            {canEdit && onEditTask && task.status !== "CLOSED" && (
              <details
                className="task-edit-control"
                open={editOpen}
                onToggle={(event) => setEditOpen(event.currentTarget.open)}
              >
                <summary>Aufgabe bearbeiten</summary>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    onEditTask({
                      taskId: task.id,
                      title: title.trim(),
                      description: description.trim() || undefined,
                      priority,
                    });
                  }}
                >
                  <label>
                    Titel
                    <input
                      required
                      minLength={2}
                      maxLength={120}
                      value={title}
                      onChange={(event) => setTitle(event.target.value)}
                    />
                  </label>
                  <label>
                    Beschreibung
                    <input
                      maxLength={1000}
                      value={description}
                      onChange={(event) => setDescription(event.target.value)}
                    />
                  </label>
                  <label>
                    Priorität
                    <select
                      value={priority}
                      onChange={(event) =>
                        setPriority(
                          event.target.value as TaskRecord["priority"],
                        )
                      }
                    >
                      <option value="LOW">Niedrig</option>
                      <option value="NORMAL">Normal</option>
                      <option value="HIGH">Hoch</option>
                      <option value="URGENT">Dringend</option>
                    </select>
                  </label>
                  <button className="button button-secondary">
                    Aufgabe speichern
                  </button>
                </form>
              </details>
            )}
            {canClose && task.status === "OPEN" && onCloseTask && (
              <button
                type="button"
                className="table-action task-close-control"
                onClick={() => onCloseTask(task.id)}
              >
                Aufgabe schließen
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
function SchedulePage({
  state,
  groups,
  today,
  offset,
  currentUserId,
  isAdmin,
  onOffset,
  onAssign,
  onComplete,
  onReopen,
}: {
  state: AppState;
  groups: [string, ShiftRecord[]][];
  today: string;
  offset: number;
  currentUserId: string;
  isAdmin: boolean;
  onOffset: (days: number) => void;
  onAssign: (id: string) => void;
  onComplete: (id: string) => void;
  onReopen: (id: string) => void;
}) {
  const weekEnd = new Date(`${today}T12:00:00`);
  weekEnd.setDate(weekEnd.getDate() + 7);
  const weekEndKey = todayKey(weekEnd);
  const needsHelp = state.shifts.filter(
    (shift) =>
      shift.date >= today &&
      shift.date < weekEndKey &&
      ["EMPTY", "UNDERSTAFFED"].includes(getStaffingStatus(shift)),
  ).length;
  const heading =
    offset === 0
      ? "Heute & die nächsten 14 Tage"
      : offset > 0
        ? "Kommende Schichten"
        : "Vergangene Schichten";
  return (
    <>
      <Heading eyebrow="PLANUNG & BESETZUNG" title="Schichtplan" />
      <section className="panel planner-toolbar">
        <div className="planner-range">
          <CalendarDays size={18} />
          <span>
            <strong>{heading}</strong>
            <small>
              {groups.length
                ? `${formatShortDate(groups[0][0])} – ${formatShortDate(groups[groups.length - 1][0])}`
                : "Keine Schichten in diesem Zeitraum"}
            </small>
          </span>
        </div>
        <div className="planner-controls">
          <button
            className="icon-button"
            aria-label="15 Tage zurück"
            onClick={() => onOffset(-15)}
          >
            <ChevronLeft size={18} />
          </button>
          <button
            className="button button-secondary"
            onClick={() => onOffset(-offset)}
          >
            Heute
          </button>
          <button
            className="icon-button"
            aria-label="15 Tage weiter"
            onClick={() => onOffset(15)}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </section>
      <div className="planner-legend">
        <span>
          <i className="legend-dot legend-empty" />
          Unbesetzt
        </span>
        <span>
          <i className="legend-dot legend-under" />
          Unterbesetzt
        </span>
        <span>
          <i className="legend-dot legend-covered" />
          Besetzt
        </span>
        <b>
          <AlertTriangle size={14} />
          {needsHelp} Lücken · nächste 7 Tage
        </b>
      </div>
      <div className="schedule-list">
        {groups.map(([date, dayShifts]) => {
          const day = new Date(`${date}T12:00:00`);
          const isToday = date === today;
          return (
            <section
              className={`day-card ${isToday ? "day-card-today" : ""}`}
              key={date}
            >
              <div className="day-heading">
                <span className="day-number">{day.getDate()}</span>
                <span className="day-copy">
                  <strong>
                    {day.toLocaleDateString("de-DE", { weekday: "long" })}
                    {isToday && <em>HEUTE</em>}
                  </strong>
                  <small>
                    {day.toLocaleDateString("de-DE", {
                      month: "long",
                      year: "numeric",
                    })}
                  </small>
                </span>
                <span className="day-coverage">
                  {
                    dayShifts.filter(
                      (shift) => getStaffingStatus(shift) === "COVERED",
                    ).length
                  }
                  /{dayShifts.length} besetzt
                </span>
              </div>
              <div className="day-shifts">
                {dayShifts.map((shift) => {
                  const status = getStaffingStatus(shift);
                  const tasks = getShiftTasks(state, shift);
                  const notes = getShiftHandovers(state, shift);
                  const assigned = shift.assignments.some(
                    (entry) => entry.userId === currentUserId,
                  );
                  const canToggleTasks = isAdmin || assigned;
                  return (
                    <article
                      key={shift.id}
                      className={`shift-card shift-${status.toLowerCase()}`}
                    >
                      <div className="shift-card-top">
                        <span className="shift-hours">
                          {shift.startsAt}–{shift.endsAt}
                        </span>
                        <Status shift={shift} />
                      </div>
                      <div className="shift-card-title">
                        <h3>{shift.typeName}</h3>
                        <span>
                          {shift.assignments.length}/{shift.minimumStaff}{" "}
                          Personen
                        </span>
                      </div>
                      <div className="shift-assignees">
                        {shift.assignments.length ? (
                          <>
                            {shift.assignments.map((person, index) => (
                              <i
                                key={person.userId}
                                className={`avatar avatar-tiny avatar-color-${index % 4}`}
                                title={person.name}
                              >
                                {initials(person.name)}
                              </i>
                            ))}
                            <span>
                              {shift.assignments
                                .map((person) => person.name.split(" ")[0])
                                .join(", ")}
                            </span>
                          </>
                        ) : (
                          <span className="no-assignees">
                            Noch keine Eintragungen
                          </span>
                        )}
                      </div>
                      <details className="shift-task-disclosure">
                        <summary>
                          <span>
                            <ClipboardCheck size={14} />
                            Aufgaben <strong>{tasks.length}</strong>
                          </span>
                          <ChevronDown size={15} />
                        </summary>
                        <div className="shift-task-list">
                          {tasks.map(({ task, carry }) => (
                            <div
                              key={task.id}
                              className={`shift-task-row ${task.status === "DONE" ? "shift-task-row-done" : ""} ${carry?.isCritical ? "shift-task-row-critical" : ""}`}
                            >
                              <button
                                type="button"
                                className={`task-check ${task.status === "DONE" ? "task-check-done" : ""}`}
                                disabled={!canToggleTasks}
                                aria-label={
                                  task.status === "DONE"
                                    ? `${task.title} wieder öffnen`
                                    : `${task.title} erledigen`
                                }
                                onClick={() =>
                                  task.status === "DONE"
                                    ? onReopen(task.id)
                                    : onComplete(task.id)
                                }
                              >
                                <Check size={15} />
                              </button>
                              <div>
                                <strong>{task.title}</strong>
                                {task.description && <p>{task.description}</p>}
                                {carry && (
                                  <small>
                                    {carry.label} · {carry.shiftsOpen}{" "}
                                    {carry.shiftsOpen === 1
                                      ? "Schicht"
                                      : "Schichten"}
                                  </small>
                                )}
                                {task.completedBy && (
                                  <small>Erledigt von {task.completedBy}</small>
                                )}
                              </div>
                            </div>
                          ))}
                          {tasks.length === 0 && (
                            <p className="shift-no-tasks">Keine Aufgaben</p>
                          )}
                        </div>
                      </details>
                      {notes.length > 0 && (
                        <div className="shift-handover-preview">
                          <MessageSquareText size={13} />
                          {notes[0].text}
                        </div>
                      )}
                      <button
                        disabled={
                          !isShiftAvailableForSelfAssignment(shift, today)
                        }
                        className={`button button-full ${assigned ? "button-joined" : status === "EMPTY" || status === "UNDERSTAFFED" ? "button-warm" : "button-outline"}`}
                        onClick={() => onAssign(shift.id)}
                      >
                        {assigned ? (
                          <>
                            <Check size={15} />
                            Eingetragen · austragen
                          </>
                        ) : (
                          <>
                            <Plus size={15} />
                            Für diese Schicht eintragen
                          </>
                        )}
                      </button>
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}
        {groups.length === 0 && <Empty title="Keine Schichten" />}
      </div>
    </>
  );
}
function TasksPage({
  state,
  isAdmin,
  currentShiftId,
  onComplete,
  onSaveNote,
  onEditTask,
  onCreateExtraTask,
  onCloseTask,
  onCloseOverdueTasks,
  noteOpen,
  setNoteOpen,
  setTaskNote,
}: {
  state: AppState;
  isAdmin: boolean;
  currentShiftId: string;
  onComplete: (id: string) => void;
  onSaveNote: (id: string) => void;
  onEditTask: (input: {
    taskId: string;
    title: string;
    description?: string;
    priority: TaskRecord["priority"];
  }) => void;
  onCreateExtraTask: (input: {
    shiftId: string;
    title: string;
    description?: string;
    priority: TaskRecord["priority"];
  }) => void;
  onCloseTask: (id: string) => void;
  onCloseOverdueTasks: () => void;
  noteOpen: string | null;
  setNoteOpen: (id: string | null) => void;
  setTaskNote: (id: string, value: string) => void;
}) {
  const [showDone, setShowDone] = useState(false);
  const [extraFormOpen, setExtraFormOpen] = useState(false);
  const [extraShiftId, setExtraShiftId] = useState("");
  const [extraTitle, setExtraTitle] = useState("");
  const [extraDescription, setExtraDescription] = useState("");
  const [extraPriority, setExtraPriority] =
    useState<TaskRecord["priority"]>("NORMAL");
  const uniqueOpenTasks = currentShiftId
    ? getUniqueOpenTasks(state.tasks, state.shifts, currentShiftId)
    : [];
  const tasks = showDone
    ? state.tasks.filter(
        (task) => task.status === "DONE" || task.status === "CLOSED",
      )
    : uniqueOpenTasks;
  const overdueTaskCount = currentShiftId
    ? getOverdueTasks(state.tasks, state.shifts, currentShiftId).length
    : 0;
  const ordered = [...tasks].sort(
    (a, b) =>
      (a.priority === "URGENT" ? -1 : a.priority === "HIGH" ? 0 : 1) -
      (b.priority === "URGENT" ? -1 : b.priority === "HIGH" ? 0 : 1),
  );
  const carry = (task: TaskRecord) =>
    getCarryOverInfo(task, state.shifts, currentShiftId);
  const isCritical = (task: TaskRecord) =>
    task.status === "OPEN" &&
    (task.priority === "URGENT" || carry(task)?.isCritical);
  const isCarried = (task: TaskRecord) =>
    task.status === "OPEN" && !isCritical(task) && carry(task);
  const groups = showDone
    ? [{ title: "Erledigt & geschlossen", kind: "regular", tasks: ordered }]
    : [
        {
          title: "Kritisch & überfällig",
          kind: "critical",
          tasks: ordered.filter(isCritical),
        },
        {
          title: "Aus vorherigen Schichten",
          kind: "carry",
          tasks: ordered.filter((task) => Boolean(isCarried(task))),
        },
        {
          title: "Pflegeaufgaben",
          kind: "care",
          tasks: ordered.filter(
            (task) =>
              task.kind === "CARE" && !isCritical(task) && !isCarried(task),
          ),
        },
        {
          title: "Reguläre Aufgaben",
          kind: "regular",
          tasks: ordered.filter(
            (task) =>
              task.kind === "STANDARD" && !isCritical(task) && !isCarried(task),
          ),
        },
        {
          title: "Sonderaufgaben",
          kind: "extra",
          tasks: ordered.filter(
            (task) =>
              task.kind === "EXTRA" && !isCritical(task) && !isCarried(task),
          ),
        },
      ];
  return (
    <>
      <Heading
        eyebrow="AUFGABEN & NACHTVERFOLGUNG"
        title="Aufgaben"
        action={
          <div className="heading-actions">
            {isAdmin && (
              <button
                className="button button-primary"
                onClick={() => setExtraFormOpen((open) => !open)}
              >
                <Plus size={15} />
                Sonderaufgabe
              </button>
            )}
            {isAdmin && !showDone && overdueTaskCount > 0 && (
              <button
                className="button button-danger-outline"
                onClick={onCloseOverdueTasks}
              >
                <AlertCircle size={15} />
                {overdueTaskCount} überfällig schließen
              </button>
            )}
            <div className="segmented-control">
              <button
                className={!showDone ? "segment-active" : ""}
                onClick={() => setShowDone(false)}
              >
                Offen <i>{uniqueOpenTasks.length}</i>
              </button>
              <button
                className={showDone ? "segment-active" : ""}
                onClick={() => setShowDone(true)}
              >
                Erledigt
              </button>
            </div>
          </div>
        }
      />
      {extraFormOpen && (
        <form
          className="config-form extra-task-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (!extraShiftId) return;
            onCreateExtraTask({
              shiftId: extraShiftId,
              title: extraTitle.trim(),
              description: extraDescription.trim() || undefined,
              priority: extraPriority,
            });
            setExtraTitle("");
            setExtraDescription("");
            setExtraFormOpen(false);
          }}
        >
          <label>
            Schicht
            <select
              required
              value={extraShiftId}
              onChange={(event) => setExtraShiftId(event.target.value)}
            >
              <option value="">Schicht wählen</option>
              {state.shifts
                .filter((shift) => shift.date >= todayKey())
                .map((shift) => (
                  <option key={shift.id} value={shift.id}>
                    {formatShortDate(shift.date)} · {shift.typeName} (
                    {shift.startsAt})
                  </option>
                ))}
            </select>
          </label>
          <label>
            Titel
            <input
              required
              minLength={2}
              maxLength={120}
              value={extraTitle}
              onChange={(event) => setExtraTitle(event.target.value)}
            />
          </label>
          <label>
            Beschreibung
            <input
              maxLength={1000}
              value={extraDescription}
              onChange={(event) => setExtraDescription(event.target.value)}
            />
          </label>
          <label>
            Priorität
            <select
              value={extraPriority}
              onChange={(event) =>
                setExtraPriority(event.target.value as TaskRecord["priority"])
              }
            >
              <option value="LOW">Niedrig</option>
              <option value="NORMAL">Normal</option>
              <option value="HIGH">Hoch</option>
              <option value="URGENT">Dringend</option>
            </select>
          </label>
          <div className="form-actions">
            <button
              type="button"
              className="button button-ghost"
              onClick={() => setExtraFormOpen(false)}
            >
              Abbrechen
            </button>
            <button className="button button-primary">
              Sonderaufgabe speichern
            </button>
          </div>
        </form>
      )}
      <div className="task-page-layout">
        <div className="task-groups">
          {groups
            .filter((group) => group.tasks.length)
            .map((group) => (
              <section className="panel task-group-panel" key={group.title}>
                <div className="task-group-heading">
                  <span className={`task-group-icon group-${group.kind}`}>
                    {group.kind === "care" ? (
                      <HeartPulse size={17} />
                    ) : group.kind === "extra" ? (
                      <Sparkles size={17} />
                    ) : group.kind === "critical" || group.kind === "carry" ? (
                      <AlertCircle size={17} />
                    ) : (
                      <ClipboardList size={17} />
                    )}
                  </span>
                  <h2>{group.title}</h2>
                  <i>{group.tasks.length}</i>
                </div>
                <div className="task-list">
                  {group.tasks.map((task) => (
                    <TaskRow
                      key={task.id}
                      task={task}
                      shifts={state.shifts}
                      currentShiftId={currentShiftId}
                      onComplete={onComplete}
                      onSaveNote={onSaveNote}
                      onEditTask={onEditTask}
                      canEdit={isAdmin}
                      onCloseTask={onCloseTask}
                      canClose={isAdmin && !showDone}
                      noteOpen={noteOpen === task.id}
                      onNoteToggle={() =>
                        setNoteOpen(noteOpen === task.id ? null : task.id)
                      }
                      onNoteChange={(value) => setTaskNote(task.id, value)}
                    />
                  ))}
                </div>
              </section>
            ))}
          {tasks.length === 0 && (
            <Empty
              title={showDone ? "Noch nichts abgeschlossen" : "Alles erledigt"}
            />
          )}
        </div>
      </div>
    </>
  );
}
function AdminPage(props: {
  state: AppState;
  staffName: string;
  setStaffName: (value: string) => void;
  staffPassword: string;
  setStaffPassword: (value: string) => void;
  serverMode: boolean;
  currentUserId: string;
  onAdd: (event: FormEvent<HTMLFormElement>) => void;
  onToggle: (id: string) => void;
  onRoleChange: (id: string) => void;
  onUpdateEmployee: (id: string, name: string) => void;
  onAddShiftType: (input: Omit<ShiftTypeRecord, "id" | "active">) => void;
  onUpdateShiftType: (shiftType: ShiftTypeRecord) => void;
  onToggleShiftType: (id: string) => void;
  onAddTemplate: (input: Omit<TaskTemplateRecord, "id" | "active">) => void;
  onUpdateTemplate: (template: TaskTemplateRecord) => void;
  onToggleTemplate: (id: string) => void;
  onAddPigeon: (input: { name: string; ringNumber?: string }) => void;
  onTogglePigeon: (id: string) => void;
}) {
  const [tab, setTab] = useState<
    "team" | "shifts" | "templates" | "pigeons" | "history"
  >("team");
  const [showStaffForm, setShowStaffForm] = useState(false);
  const [showShiftForm, setShowShiftForm] = useState(false);
  const [showTemplateForm, setShowTemplateForm] = useState(false);
  const [showPigeonForm, setShowPigeonForm] = useState(false);
  const [shiftName, setShiftName] = useState("");
  const [startsAt, setStartsAt] = useState("07:00");
  const [endsAt, setEndsAt] = useState("11:00");
  const [minimumStaff, setMinimumStaff] = useState("2");
  const [templateTitle, setTemplateTitle] = useState("");
  const [templateDescription, setTemplateDescription] = useState("");
  const [templateShiftId, setTemplateShiftId] = useState(
    props.state.shiftTypes[0]?.id ?? "",
  );
  const [templatePriority, setTemplatePriority] =
    useState<TaskRecord["priority"]>("NORMAL");
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [pigeonName, setPigeonName] = useState("");
  const [ringNumber, setRingNumber] = useState("");
  const dayOptions = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

  function submitShiftType(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    props.onAddShiftType({
      name: shiftName.trim(),
      startsAt,
      endsAt,
      minimumStaff: Number(minimumStaff),
      sortOrder: props.state.shiftTypes.length + 1,
    });
    setShiftName("");
    setShowShiftForm(false);
  }

  function submitTemplate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!templateShiftId) return;
    props.onAddTemplate({
      title: templateTitle.trim(),
      description: templateDescription.trim() || undefined,
      priority: templatePriority,
      shiftTypeIds: [templateShiftId],
      weekdays,
    });
    setTemplateTitle("");
    setTemplateDescription("");
    setWeekdays([]);
    setShowTemplateForm(false);
  }

  function submitPigeon(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    props.onAddPigeon({
      name: pigeonName.trim(),
      ringNumber: ringNumber.trim() || undefined,
    });
    setPigeonName("");
    setRingNumber("");
  }

  return (
    <>
      <Heading eyebrow="VERWALTUNG" title="Administration" />
      <div className="admin-tabs">
        {(
          [
            ["team", "Team", Users],
            ["shifts", "Schichten", CalendarDays],
            ["templates", "Aufgaben", ClipboardList],
            ["pigeons", "Tauben", Bird],
            ["history", "Verlauf", Clock3],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            className={tab === id ? "admin-tab-active" : ""}
            onClick={() => setTab(id)}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
      </div>
      {tab === "team" && (
        <section className="panel admin-panel">
          <div className="admin-panel-header">
            <div>
              <h2>Team</h2>
            </div>
            <div className="admin-heading-actions">
              <span className="group-count">
                {props.state.team.filter((member) => member.active).length}{" "}
                aktiv
              </span>
              <button
                className="button button-primary"
                onClick={() => setShowStaffForm((open) => !open)}
              >
                <Plus size={16} />
                Person
              </button>
            </div>
          </div>
          {showStaffForm && (
            <form
              className="add-staff-form admin-create-form"
              onSubmit={(event) => {
                props.onAdd(event);
                setShowStaffForm(false);
              }}
            >
              <div
                className={`inline-form ${props.serverMode ? "inline-form-server" : ""}`}
              >
                <input
                  id="new-staff"
                  aria-label="Benutzername"
                  required
                  minLength={2}
                  placeholder="Benutzername"
                  value={props.staffName}
                  onChange={(event) => props.setStaffName(event.target.value)}
                />
                {props.serverMode && (
                  <input
                    aria-label="Passwort"
                    type="password"
                    required
                    minLength={4}
                    placeholder="Passwort (4+ Zeichen)"
                    value={props.staffPassword}
                    onChange={(event) =>
                      props.setStaffPassword(event.target.value)
                    }
                  />
                )}
                <button className="button button-primary">Speichern</button>
              </div>
            </form>
          )}
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Rolle</th>
                  <th>Status</th>
                  <th>Aktionen</th>
                </tr>
              </thead>
              <tbody>
                {props.state.team.map((member) => (
                  <tr key={member.id}>
                    <td>
                      <span className="member-cell">
                        <i className="avatar avatar-small avatar-sage">
                          {member.initials}
                        </i>
                        <strong>{member.name}</strong>
                      </span>
                    </td>
                    <td>{member.role === "ADMIN" ? "Admin" : "Mitarbeiter"}</td>
                    <td>
                      <span
                        className={`member-status ${member.active ? "member-active" : "member-inactive"}`}
                      >
                        <i />
                        {member.active ? "Aktiv" : "Inaktiv"}
                      </span>
                    </td>
                    <td>
                      <div className="table-actions">
                        <EmployeeEditControl
                          employee={member}
                          onSave={props.onUpdateEmployee}
                        />
                        <button
                          className="table-action"
                          disabled={member.id === props.currentUserId}
                          onClick={() => props.onRoleChange(member.id)}
                        >
                          Rolle ändern
                        </button>
                        <button
                          className="table-action"
                          disabled={member.id === props.currentUserId}
                          onClick={() => props.onToggle(member.id)}
                        >
                          {member.active ? "Deaktivieren" : "Aktivieren"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {tab === "shifts" && (
        <section className="panel admin-panel">
          <div className="admin-panel-header">
            <div>
              <h2>Schichtarten</h2>
            </div>
            <button
              className="button button-primary"
              onClick={() => setShowShiftForm((open) => !open)}
            >
              <Plus size={16} />
              Schichtart
            </button>
          </div>
          {showShiftForm && (
            <form className="config-form" onSubmit={submitShiftType}>
              <label>
                Name
                <input
                  required
                  minLength={2}
                  maxLength={60}
                  value={shiftName}
                  onChange={(event) => setShiftName(event.target.value)}
                  placeholder="z. B. Kontrollrunde"
                />
              </label>
              <label>
                Beginn
                <input
                  required
                  type="time"
                  value={startsAt}
                  onChange={(event) => setStartsAt(event.target.value)}
                />
              </label>
              <label>
                Ende
                <input
                  required
                  type="time"
                  value={endsAt}
                  onChange={(event) => setEndsAt(event.target.value)}
                />
              </label>
              <label>
                Mindestbesetzung
                <input
                  required
                  type="number"
                  min={1}
                  max={50}
                  value={minimumStaff}
                  onChange={(event) => setMinimumStaff(event.target.value)}
                />
              </label>
              <div className="form-actions">
                <button
                  type="button"
                  className="button button-ghost"
                  onClick={() => setShowShiftForm(false)}
                >
                  Abbrechen
                </button>
                <button className="button button-primary">
                  Speichern & Schichten erzeugen
                </button>
              </div>
            </form>
          )}
          <div className="config-list">
            {props.state.shiftTypes.map((item, index) => (
              <div className="config-row" key={item.id}>
                <i className="config-order">
                  {String(item.sortOrder || index + 1).padStart(2, "0")}
                </i>
                <span className="config-main">
                  <strong>{item.name}</strong>
                  <small>
                    {item.startsAt}–{item.endsAt}
                  </small>
                </span>
                <span className="config-min">
                  <strong>{item.minimumStaff}</strong>
                  <small>Personen min.</small>
                </span>
                <span
                  className={`member-status ${item.active ? "member-active" : "member-inactive"}`}
                >
                  <i />
                  {item.active ? "Aktiv" : "Inaktiv"}
                </span>
                <ShiftTypeEditControl
                  shiftType={item}
                  onSave={props.onUpdateShiftType}
                />
                <button
                  className="table-action"
                  onClick={() => props.onToggleShiftType(item.id)}
                >
                  {item.active ? "Deaktivieren" : "Aktivieren"}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
      {tab === "templates" && (
        <section className="panel admin-panel">
          <div className="admin-panel-header">
            <div>
              <h2>Aufgabenvorlagen</h2>
            </div>
            <button
              className="button button-primary"
              onClick={() => setShowTemplateForm((open) => !open)}
            >
              <Plus size={16} />
              Vorlage
            </button>
          </div>
          {showTemplateForm && (
            <form className="config-form" onSubmit={submitTemplate}>
              <label>
                Titel
                <input
                  required
                  minLength={2}
                  maxLength={120}
                  value={templateTitle}
                  onChange={(event) => setTemplateTitle(event.target.value)}
                  placeholder="Aufgabe"
                />
              </label>
              <label>
                Beschreibung
                <input
                  maxLength={1000}
                  value={templateDescription}
                  onChange={(event) =>
                    setTemplateDescription(event.target.value)
                  }
                  placeholder="Optional"
                />
              </label>
              <label>
                Schichtart
                <select
                  required
                  value={templateShiftId}
                  onChange={(event) => setTemplateShiftId(event.target.value)}
                >
                  {props.state.shiftTypes
                    .filter((type) => type.active)
                    .map((type) => (
                      <option key={type.id} value={type.id}>
                        {type.name}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Priorität
                <select
                  value={templatePriority}
                  onChange={(event) =>
                    setTemplatePriority(
                      event.target.value as TaskRecord["priority"],
                    )
                  }
                >
                  <option value="LOW">Niedrig</option>
                  <option value="NORMAL">Normal</option>
                  <option value="HIGH">Hoch</option>
                  <option value="URGENT">Dringend</option>
                </select>
              </label>
              <fieldset className="weekday-field">
                <legend>Wochentage (leer = täglich)</legend>
                {dayOptions.map((day, index) => (
                  <label key={day}>
                    <input
                      type="checkbox"
                      checked={weekdays.includes(index)}
                      onChange={() =>
                        setWeekdays((current) =>
                          current.includes(index)
                            ? current.filter((value) => value !== index)
                            : [...current, index],
                        )
                      }
                    />
                    {day}
                  </label>
                ))}
              </fieldset>
              <div className="form-actions">
                <button
                  type="button"
                  className="button button-ghost"
                  onClick={() => setShowTemplateForm(false)}
                >
                  Abbrechen
                </button>
                <button className="button button-primary">
                  Vorlage speichern
                </button>
              </div>
            </form>
          )}
          <div className="template-list">
            {props.state.taskTemplates.map((template) => (
              <div className="template-row" key={template.id}>
                <span className="task-group-icon group-regular">
                  <ClipboardList size={16} />
                </span>
                <span className="config-main">
                  <strong>{template.title}</strong>
                  <small>
                    {template.shiftTypeIds
                      .map(
                        (id) =>
                          props.state.shiftTypes.find((type) => type.id === id)
                            ?.name ?? "Schicht",
                      )
                      .join(", ")}{" "}
                    · {template.priority.toLowerCase()}
                    {template.weekdays.length
                      ? ` · ${template.weekdays.map((day) => dayOptions[day]).join(", ")}`
                      : " · täglich"}
                  </small>
                </span>
                <span
                  className={`member-status ${template.active ? "member-active" : "member-inactive"}`}
                >
                  <i />
                  {template.active ? "Aktiv" : "Inaktiv"}
                </span>
                <TaskTemplateEditControl
                  template={template}
                  shiftTypes={props.state.shiftTypes}
                  onSave={props.onUpdateTemplate}
                />
                <button
                  className="table-action"
                  onClick={() => props.onToggleTemplate(template.id)}
                >
                  {template.active ? "Deaktivieren" : "Aktivieren"}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
      {tab === "pigeons" && (
        <section className="panel admin-panel">
          <div className="admin-panel-header">
            <div>
              <h2>Tauben</h2>
            </div>
            <div className="admin-heading-actions">
              <span className="group-count">
                {props.state.pigeons.filter((pigeon) => pigeon.active).length}{" "}
                aktiv
              </span>
              <button
                className="button button-primary"
                onClick={() => setShowPigeonForm((open) => !open)}
              >
                <Plus size={16} />
                Taube
              </button>
            </div>
          </div>
          {showPigeonForm && (
            <form
              className="add-staff-form admin-create-form"
              onSubmit={(event) => {
                submitPigeon(event);
                setShowPigeonForm(false);
              }}
            >
              <div className="inline-form">
                <input
                  id="pigeon-name"
                  aria-label="Name"
                  required
                  minLength={1}
                  maxLength={100}
                  placeholder="Name"
                  value={pigeonName}
                  onChange={(event) => setPigeonName(event.target.value)}
                />
                <input
                  aria-label="Ringnummer"
                  maxLength={40}
                  placeholder="Ring (optional)"
                  value={ringNumber}
                  onChange={(event) => setRingNumber(event.target.value)}
                />
                <button className="button button-primary">Speichern</button>
              </div>
            </form>
          )}
          <div className="config-list">
            {props.state.pigeons.map((pigeon) => (
              <div className="config-row" key={pigeon.id}>
                <span className="pigeon-avatar">
                  <Bird size={18} />
                </span>
                <span className="config-main">
                  <strong>{pigeon.name}</strong>
                  <small>
                    {pigeon.ringNumber
                      ? `Ring ${pigeon.ringNumber}`
                      : "Kein Ring"}
                  </small>
                </span>
                <span
                  className={`member-status ${pigeon.active ? "member-active" : "member-inactive"}`}
                >
                  <i />
                  {pigeon.active ? "Aktiv" : "Inaktiv"}
                </span>
                <button
                  className="table-action"
                  onClick={() => props.onTogglePigeon(pigeon.id)}
                >
                  {pigeon.active ? "Deaktivieren" : "Reaktivieren"}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
      {tab === "history" && (
        <section className="panel admin-panel">
          <div className="admin-panel-header">
            <div>
              <h2>Verlauf</h2>
            </div>
            <span className="group-count">
              {props.state.auditEvents.length}
            </span>
          </div>
          {props.state.auditEvents.length ? (
            <div className="audit-list">
              {props.state.auditEvents.map((event) => (
                <article className="audit-row" key={event.id}>
                  <span className="audit-event-icon">
                    <ShieldCheck size={16} />
                  </span>
                  <div>
                    <strong>{auditActionLabel(event.action)}</strong>
                    <small>
                      {event.actorName ?? "System"} ·{" "}
                      {new Date(event.createdAt).toLocaleString("de-DE")}
                    </small>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <Empty title="Noch keine Einträge" />
          )}
        </section>
      )}
    </>
  );
}
function Empty({ title }: { title: string }) {
  return (
    <div className="empty-state">
      <span>
        <ClipboardCheck size={21} />
      </span>
      <strong>{title}</strong>
    </div>
  );
}

function auditActionLabel(action: string): string {
  const labels: Record<string, string> = {
    TASK_COMPLETED: "Aufgabe erledigt",
    TASK_REOPENED: "Aufgabe wieder geöffnet",
    TASK_NOTE_UPDATED: "Aufgabennotiz geändert",
    TASK_CONSCIOUSLY_CLOSED: "Aufgabe administrativ geschlossen",
    OVERDUE_TASKS_CLOSED: "Überfällige Aufgaben geschlossen",
    EXTRA_TASK_CREATED: "Sonderaufgabe angelegt",
    SHIFT_ASSIGNMENTS_CHANGED: "Schichtbesetzung geändert",
    SHIFT_SELF_ASSIGNED: "Für Schicht eingetragen",
    SHIFT_SELF_REMOVED: "Aus Schicht ausgetragen",
    HANDOVER_CREATED: "Übergabe erstellt",
    USER_CREATED: "Mitarbeiter angelegt",
    USER_DETAILS_UPDATED: "Mitarbeiterdaten geändert",
    USER_DEACTIVATED: "Mitarbeiter deaktiviert",
    USER_REACTIVATED: "Mitarbeiter reaktiviert",
    USER_ROLE_CHANGED: "Mitarbeiterrolle geändert",
    SHIFT_TYPE_CREATED: "Schichtart angelegt",
    SHIFT_TYPE_UPDATED: "Schichtart geändert",
    SHIFT_TYPE_DEACTIVATED: "Schichtart deaktiviert",
    TASK_TEMPLATE_CREATED: "Aufgabenvorlage angelegt",
    TASK_TEMPLATE_UPDATED: "Aufgabenvorlage geändert",
    CARE_CASE_STARTED: "Pflegefall gestartet",
    CARE_CASE_ENDED: "Pflegefall beendet",
    PIGEON_CREATED: "Taube angelegt",
    PIGEON_DEACTIVATED: "Taube deaktiviert",
  };
  return labels[action] ?? action.replaceAll("_", " ").toLowerCase();
}
