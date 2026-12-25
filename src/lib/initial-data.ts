import type { ShiftRecord, TaskRecord } from "@/domain/operations";

export interface TeamMember {
  id: string;
  name: string;
  email?: string;
  role: "ADMIN" | "STAFF";
  active: boolean;
  initials: string;
}

export interface CareCaseRecord {
  id: string;
  pigeonId?: string;
  pigeon: string;
  ringNumber: string;
  startedAt: string;
  endsAt?: string;
  endedAt?: string;
  status: "ACTIVE" | "ENDED";
  reason: string;
  careNotes: string;
  careTasks: string[];
  rules: {
    id: string;
    shiftTypeId: string;
    title: string;
    description?: string;
  }[];
  photoDataUrl?: string;
}

export interface HandoverRecord {
  id: string;
  shiftId: string;
  authorId: string;
  author: string;
  text: string;
  createdAt: string;
  photoDataUrl?: string;
}

export interface ChatMessageRecord {
  id: string;
  authorId: string;
  author: string;
  text?: string;
  createdAt: string;
  photoDataUrl?: string;
}

export interface ShiftTypeRecord {
  id: string;
  name: string;
  startsAt: string;
  endsAt: string;
  sortOrder: number;
  minimumStaff: number;
  active: boolean;
}

export interface TaskTemplateRecord {
  id: string;
  title: string;
  description?: string;
  priority: TaskRecord["priority"];
  active: boolean;
  shiftTypeIds: string[];
  weekdays: number[];
}

export interface PigeonRecord {
  id: string;
  name: string;
  ringNumber?: string;
  active: boolean;
}

export interface AuditEventRecord {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  actorName?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface AppState {
  shifts: ShiftRecord[];
  tasks: TaskRecord[];
  team: TeamMember[];
  careCases: CareCaseRecord[];
  handovers: HandoverRecord[];
  chatMessages: ChatMessageRecord[];
  shiftTypes: ShiftTypeRecord[];
  taskTemplates: TaskTemplateRecord[];
  pigeons: PigeonRecord[];
  auditEvents: AuditEventRecord[];
  unreadCommunication: {
    handovers: number;
    chat: number;
  };
}

const shiftTypes: ShiftTypeRecord[] = [
  {
    id: "morning",
    name: "Morgenschicht",
    startsAt: "07:00",
    endsAt: "11:00",
    sortOrder: 1,
    minimumStaff: 2,
    active: true,
  },
  {
    id: "afternoon",
    name: "Nachmittag",
    startsAt: "14:00",
    endsAt: "17:00",
    sortOrder: 2,
    minimumStaff: 2,
    active: true,
  },
  {
    id: "evening",
    name: "Abendschicht",
    startsAt: "18:00",
    endsAt: "20:00",
    sortOrder: 3,
    minimumStaff: 1,
    active: true,
  },
];

const taskTemplates: TaskTemplateRecord[] = [
  {
    id: "template-water",
    title: "Wasser wechseln",
    description: "Trinkwasser erneuern und Näpfe ausspülen.",
    priority: "NORMAL",
    active: true,
    shiftTypeIds: ["morning"],
    weekdays: [],
  },
  {
    id: "template-feed",
    title: "Futter auffüllen",
    description: "Körnerfutter für alle Volieren auffüllen.",
    priority: "NORMAL",
    active: true,
    shiftTypeIds: ["morning"],
    weekdays: [],
  },
  {
    id: "template-count",
    title: "Tiere zählen",
    description: "Bestand vor dem Verschließen prüfen.",
    priority: "NORMAL",
    active: true,
    shiftTypeIds: ["evening"],
    weekdays: [],
  },
];

const team: TeamMember[] = [
  {
    id: "mira",
    name: "Mira Petersen",
    role: "ADMIN",
    active: true,
    initials: "MP",
  },
  {
    id: "jonas",
    name: "Jonas Weber",
    role: "STAFF",
    active: true,
    initials: "JW",
  },
  {
    id: "sophie",
    name: "Sophie Klein",
    role: "STAFF",
    active: true,
    initials: "SK",
  },
  {
    id: "luca",
    name: "Luca Brandt",
    role: "STAFF",
    active: true,
    initials: "LB",
  },
];

function dateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function createInitialData(today = new Date()): AppState {
  const shifts: ShiftRecord[] = [];
  const tasks: TaskRecord[] = [];

  for (let dayOffset = -2; dayOffset <= 14; dayOffset += 1) {
    const date = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() + dayOffset,
    );
    const dateString = dateKey(date);

    shiftTypes.forEach((type, typeIndex) => {
      const id = `${dateString}-${type.id}`;
      const assignments =
        dayOffset === 0 && typeIndex === 0
          ? [{ userId: "mira", name: "Mira Petersen" }]
          : dayOffset === 0 && typeIndex === 1
            ? [
                { userId: "jonas", name: "Jonas Weber" },
                { userId: "sophie", name: "Sophie Klein" },
              ]
            : dayOffset > 0 && (dayOffset + typeIndex) % 4 === 0
              ? [{ userId: "luca", name: "Luca Brandt" }]
              : dayOffset > 0 && (dayOffset + typeIndex) % 3 === 0
                ? [
                    { userId: "sophie", name: "Sophie Klein" },
                    { userId: "jonas", name: "Jonas Weber" },
                  ]
                : [];
      shifts.push({
        id,
        shiftTypeId: type.id,
        date: dateString,
        typeName: type.name,
        startsAt: type.startsAt,
        endsAt: type.endsAt,
        minimumStaff: type.minimumStaff,
        assignments,
        isCompleted: dayOffset < 0,
      });
    });
  }

  const todayKey = dateKey(today);
  const yesterday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() - 1,
  );
  const yesterdayKey = dateKey(yesterday);
  const taskSeeds = [
    {
      id: "carry-water",
      source: `${yesterdayKey}-evening`,
      title: "Wasserbehälter gründlich reinigen",
      description: "Gestern nicht mehr geschafft – bitte heute nachholen.",
      kind: "STANDARD" as const,
      priority: "HIGH" as const,
    },
    {
      id: "today-feed",
      source: `${todayKey}-morning`,
      title: "Futter auffüllen",
      description: "Körnerfutter für alle Volieren auffüllen.",
      kind: "STANDARD" as const,
      priority: "NORMAL" as const,
    },
    {
      id: "today-check",
      source: `${todayKey}-morning`,
      title: "Volieren kontrollieren",
      description: "Türen, Gitter und Trinknäpfe prüfen.",
      kind: "STANDARD" as const,
      priority: "NORMAL" as const,
    },
    {
      id: "care-check",
      source: `${todayKey}-morning`,
      title: "Zustand kontrollieren",
      description: "Beobachtungen in der Übergabe dokumentieren.",
      kind: "CARE" as const,
      priority: "HIGH" as const,
      pigeon: "Luna · Ring 4711",
      careCaseId: "care-luna",
    },
    {
      id: "today-evening",
      source: `${todayKey}-evening`,
      title: "Tiere zählen",
      description: "Bestand vor dem Verschließen prüfen.",
      kind: "STANDARD" as const,
      priority: "NORMAL" as const,
    },
    {
      id: "extra-clean",
      source: `${todayKey}-afternoon`,
      title: "Eingangsbereich fegen",
      description: "Einmalige Zusatzaufgabe.",
      kind: "EXTRA" as const,
      priority: "LOW" as const,
    },
  ];
  taskSeeds.forEach((seed) => {
    tasks.push({
      ...seed,
      shiftId: seed.source,
      sourceShiftId: seed.source,
      status: "OPEN",
    });
  });

  return {
    shifts,
    tasks,
    team,
    shiftTypes,
    taskTemplates,
    pigeons: [
      { id: "pigeon-luna", name: "Luna", ringNumber: "4711", active: true },
      { id: "pigeon-feder", name: "Feder", ringNumber: "3082", active: true },
    ],
    auditEvents: [],
    unreadCommunication: { handovers: 0, chat: 0 },
    careCases: [
      {
        id: "care-luna",
        pigeon: "Luna",
        ringNumber: "4711",
        startedAt: todayKey,
        endsAt: dateKey(
          new Date(today.getFullYear(), today.getMonth(), today.getDate() + 4),
        ),
        status: "ACTIVE",
        reason: "Benötigt vorübergehend besondere Beobachtung",
        careNotes:
          "Hinweise gemäß Pflegeplan beachten und Veränderungen in der Übergabe notieren.",
        careTasks: [
          "Zustand kontrollieren · morgens",
          "Futteraufnahme notieren · abends",
        ],
        rules: [
          {
            id: "care-rule-luna-morning",
            shiftTypeId: "morning",
            title: "Zustand kontrollieren",
          },
          {
            id: "care-rule-luna-evening",
            shiftTypeId: "evening",
            title: "Futteraufnahme notieren",
          },
        ],
      },
      {
        id: "care-feder",
        pigeon: "Feder",
        ringNumber: "3082",
        startedAt: dateKey(
          new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1),
        ),
        status: "ACTIVE",
        reason: "Ruhiger Bereich und zusätzliche Kontrollen",
        careNotes: "Nutzergepflegte Pflegehinweise ansehen.",
        careTasks: ["Ruhebereich kontrollieren · morgens"],
        rules: [
          {
            id: "care-rule-feder",
            shiftTypeId: "morning",
            title: "Ruhebereich kontrollieren",
          },
        ],
      },
    ],
    handovers: [
      {
        id: "handover-1",
        shiftId: `${todayKey}-morning`,
        authorId: "jonas",
        author: "Jonas Weber",
        text: "Futtersack im hinteren Lager ist fast leer.",
        createdAt: new Date(
          today.getFullYear(),
          today.getMonth(),
          today.getDate(),
          8,
          15,
        ).toISOString(),
      },
      {
        id: "handover-2",
        shiftId: `${todayKey}-morning`,
        authorId: "sophie",
        author: "Sophie Klein",
        text: "Luna hat heute Morgen etwas weniger gefressen – bitte weiter beobachten.",
        createdAt: new Date(
          today.getFullYear(),
          today.getMonth(),
          today.getDate(),
          8,
          40,
        ).toISOString(),
      },
    ],
    chatMessages: [
      {
        id: "chat-1",
        authorId: "jonas",
        author: "Jonas Weber",
        text: "Guten Morgen, ich bin heute um 7 Uhr da.",
        createdAt: new Date(
          today.getFullYear(),
          today.getMonth(),
          today.getDate(),
          6,
          42,
        ).toISOString(),
      },
    ],
  };
}
