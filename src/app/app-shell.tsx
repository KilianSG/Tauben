"use client";

import {
  Bird,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  HeartPulse,
  Home,
  Menu,
  MessageCircle,
  Settings2,
} from "lucide-react";
import {
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  addChatMessage,
  deleteChatMessage,
  deleteShiftHandover,
  addShiftHandover,
  markCommunicationRead,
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
  getCurrentOrNextShift,
  getOverdueTasks,
  getRelatedOpenTaskIds,
  getStaffingStatus,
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
import { formatDate, initials, todayKey } from "@/lib/format";
import DatabaseCarePage from "@/app/care-page";
import AdminAssignmentPanel from "@/app/admin-assignment-panel";
import OperationalContent from "@/app/views/operational-content";
import AdminPage from "@/app/views/admin-page";
import CommunicationPage from "@/app/views/communication-page";

type Page = "home" | "schedule" | "tasks" | "care" | "communication" | "admin";
type CareCaseInput = {
  pigeonId: string;
  pigeonSnapshot?: { name: string; ringNumber?: string };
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
  { id: "communication", label: "Kommunikation", icon: MessageCircle },
];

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
  const [targetShiftId, setTargetShiftId] = useState<string>();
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
            chatMessages: parsed.chatMessages ?? defaults.chatMessages,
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
  const myNextShift = visibleShifts
    .filter(
      (shift) =>
        shift.date >= today &&
        shift.assignments.some((assignment) => assignment.userId === user?.id),
    )
    .sort((a, b) =>
      `${a.date}-${a.startsAt}`.localeCompare(`${b.date}-${b.startsAt}`),
    )[0];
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
      authorId: user.id,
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
  const sendHandover = (
    shiftId: string,
    text: string,
    photoDataUrl?: string,
  ) => {
    if (!user || !text.trim() || text.trim().length < 2) return;
    if (serverMode) {
      void runServerMutation(
        () => addShiftHandover(shiftId, text, photoDataUrl),
        "Übergabe gesendet",
      );
      return;
    }
    setData((current) => ({
      ...current,
      handovers: [
        ...current.handovers,
        {
          id: crypto.randomUUID(),
          shiftId,
          authorId: user.id,
          author: user.name,
          text,
          photoDataUrl,
          createdAt: new Date().toISOString(),
        },
      ],
    }));
  };
  const sendChatMessage = (text: string, photoDataUrl?: string) => {
    if (!user || (!text.trim() && !photoDataUrl)) return;
    if (serverMode) {
      void runServerMutation(
        () => addChatMessage(text || undefined, photoDataUrl),
        "Nachricht gesendet",
      );
      return;
    }
    setData((current) => ({
      ...current,
      chatMessages: [
        ...current.chatMessages,
        {
          id: crypto.randomUUID(),
          authorId: user.id,
          author: user.name,
          text: text || undefined,
          photoDataUrl,
          createdAt: new Date().toISOString(),
        },
      ],
    }));
  };
  const markCommunicationAsRead = useCallback(
    (kind: "handovers" | "chat") => {
      setData((current) => ({
        ...current,
        unreadCommunication: {
          ...current.unreadCommunication,
          [kind]: 0,
        },
      }));
      if (serverMode) {
        void markCommunicationRead(kind);
      }
    },
    [serverMode],
  );
  const removeChatMessage = (messageId: string) => {
    if (!window.confirm("Nachricht und eingebettetes Bild endgültig löschen?"))
      return;
    if (serverMode) {
      void runServerMutation(
        () => deleteChatMessage(messageId),
        "Nachricht gelöscht",
      );
      return;
    }
    setData((current) => ({
      ...current,
      chatMessages: current.chatMessages.filter(
        (message) => message.id !== messageId,
      ),
    }));
  };
  const removeShiftHandover = (noteId: string) => {
    if (!window.confirm("Übergabe und eingebettetes Bild endgültig löschen?"))
      return;
    if (serverMode) {
      void runServerMutation(
        () => deleteShiftHandover(noteId),
        "Übergabe gelöscht",
      );
      return;
    }
    setData((current) => ({
      ...current,
      handovers: current.handovers.filter((note) => note.id !== noteId),
    }));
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
    const pigeon =
      state.pigeons.find((entry) => entry.id === input.pigeonId) ??
      (input.pigeonSnapshot
        ? {
            id: input.pigeonId,
            active: true,
            ...input.pigeonSnapshot,
          }
        : undefined);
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
      rules: input.rules.map((rule) => ({
        id: crypto.randomUUID(),
        shiftTypeId: rule.shiftTypeId,
        title: rule.title,
        description: rule.description,
      })),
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
    rules: {
      id?: string;
      shiftTypeId: string;
      title: string;
      description?: string;
    }[];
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
              rules: input.rules.map((rule) => ({
                id: rule.id ?? crypto.randomUUID(),
                shiftTypeId: rule.shiftTypeId,
                title: rule.title,
                description: rule.description,
              })),
              careTasks: input.rules.map(
                (rule) =>
                  `${rule.title} · ${current.shiftTypes.find((type) => type.id === rule.shiftTypeId)?.name.toLowerCase() ?? "schicht"}`,
              ),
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
  const addPigeon = async (input: { name: string; ringNumber?: string }) => {
    if (serverMode) {
      try {
        let created: { id: string };
        try {
          created = (await persistPigeon(input)) as { id: string };
        } catch (error) {
          const message = error instanceof Error ? error.message : "";
          const match = message.match(/^REPLACE_INACTIVE_PIGEON:([^:]+):(.+)$/);
          if (!match) throw error;
          const [, oldName, ring] = match;
          if (
            !window.confirm(
              `Die inaktive Taube „${oldName}“ verwendet bereits Ring ${ring}. Alten Eintrag entfernen/freigeben und eine neue Taube anlegen?`,
            )
          ) {
            throw new Error("Vorgang abgebrochen.");
          }
          created = (await persistPigeon({
            ...input,
            replaceInactive: true,
          })) as { id: string };
        }
        setToast("Taube hinzugefügt");
        router.refresh();
        return created;
      } catch (error) {
        setToast(
          error instanceof Error
            ? error.message
            : "Taube konnte nicht hinzugefügt werden.",
        );
        throw error;
      }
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
    return { id: pigeon.id };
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

  const operationalContent = (
    <OperationalContent
      page={page === "schedule" || page === "tasks" ? page : "home"}
      state={operationalState}
      dayGroups={dayGroups}
      today={today}
      plannerOffset={plannerOffset}
      targetShiftId={targetShiftId}
      currentUserId={user?.id ?? USER_ID}
      currentUserName={user?.name ?? "Mitarbeiter"}
      isAdmin={isAdmin}
      nextShift={nextShift}
      myNextShift={myNextShift}
      openTasks={openTasks}
      todayShifts={todayShifts}
      underfilled={underfilledCount}
      noteOpen={noteOpen}
      handoverOpen={handoverOpen}
      handoverText={handoverText}
      handoverPhoto={handoverPhoto}
      scheduleAdmin={
        isAdmin ? (
          <AdminAssignmentPanel
            groups={dayGroups}
            team={state.team}
            onSave={setAssignments}
          />
        ) : undefined
      }
      onOffset={(days) => setPlannerOffset((value) => value + days)}
      onOpenShift={(shiftId) => {
        const shift = visibleShifts.find((entry) => entry.id === shiftId);
        if (!shift) return;
        const dayDifference = Math.round(
          (new Date(`${shift.date}T12:00:00`).getTime() -
            new Date(`${today}T12:00:00`).getTime()) /
            86_400_000,
        );
        setPlannerOffset(Math.floor(dayDifference / 15) * 15);
        setTargetShiftId(shiftId);
        setPage("schedule");
      }}
      onAssign={toggleAssignment}
      onComplete={completeTask}
      onReopen={reopenTask}
      onSaveNote={saveTaskNote}
      onEditTask={updateTaskDetails}
      onCreateExtraTask={addExtraTask}
      onCloseTask={closeTask}
      onCloseOverdueTasks={closeOverdueTasks}
      onNavigate={setPage}
      setNoteOpen={setNoteOpen}
      setTaskNote={setTaskNote}
      setHandoverOpen={setHandoverOpen}
      setHandoverText={setHandoverText}
      setHandoverPhoto={setHandoverPhoto}
      onPhotoError={setToast}
      onHandover={saveHandover}
      onSendHandover={sendHandover}
    />
  );

  const content =
    page === "care" ? (
      <DatabaseCarePage
        state={state}
        isAdmin={isAdmin}
        onCreate={addCareCase}
        onUpdate={updateCareCaseDetails}
        onEnd={finishCareCase}
        onPhotoError={setToast}
        onCreatePigeon={addPigeon}
      />
    ) : page === "communication" ? (
      <CommunicationPage
        state={operationalState}
        currentUserId={user?.id ?? USER_ID}
        onSendHandover={sendHandover}
        onSendChat={sendChatMessage}
        onPhotoError={setToast}
        onRead={markCommunicationAsRead}
        isAdmin={isAdmin}
        onDeleteChat={removeChatMessage}
        onDeleteHandover={removeShiftHandover}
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
        onAddPigeon={(input) => void addPigeon(input)}
        onTogglePigeon={togglePigeon}
      />
    ) : page === "home" || page === "schedule" || page === "tasks" ? (
      operationalContent
    ) : null;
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
            <small>SÜDKREUZ</small>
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
              {id === "communication" &&
                state.unreadCommunication.handovers +
                  state.unreadCommunication.chat >
                  0 && (
                  <i className="nav-count">
                    {state.unreadCommunication.handovers +
                      state.unreadCommunication.chat}
                  </i>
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
