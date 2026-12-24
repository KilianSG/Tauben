"use client";
import { useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ClipboardList,
  Feather,
  HeartPulse,
  Plus,
  Sparkles,
} from "lucide-react";
import type { AppState } from "@/lib/initial-data";
import { formatShortDate, todayKey } from "@/lib/format";
import {
  getCarryOverInfo,
  getOverdueTasks,
  getUniqueOpenTasks,
  type ShiftRecord,
  type TaskRecord,
} from "@/domain/operations";
import { Empty, Heading } from "./shared";

export function TaskRow({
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
export default function TasksPage({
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
