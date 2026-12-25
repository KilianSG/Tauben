"use client";
import { useState, type FormEvent } from "react";
import {
  Bird,
  CalendarDays,
  ClipboardList,
  Clock3,
  Plus,
  ShieldCheck,
  Users,
} from "lucide-react";
import type {
  AppState,
  ShiftTypeRecord,
  TaskTemplateRecord,
} from "@/lib/initial-data";
import type { TaskRecord } from "@/domain/operations";
import { Empty, Heading } from "./shared";
import { formatDateTime } from "@/lib/format";
import {
  EmployeeEditControl,
  ShiftTypeEditControl,
  TaskTemplateEditControl,
} from "@/app/admin-edit-controls";

export default function AdminPage(props: {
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
                      {formatDateTime(event.createdAt)}
                    </small>
                    <p className="audit-detail">{auditEventDetail(event)}</p>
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
    CHAT_MESSAGE_CREATED: "Team-Nachricht gesendet",
    CHAT_MESSAGE_DELETED: "Team-Nachricht gelöscht",
    HANDOVER_DELETED: "Übergabe gelöscht",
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
    PIGEON_REPLACED: "Inaktive Taube ersetzt",
    PIGEON_DEACTIVATED: "Taube deaktiviert",
  };
  return labels[action] ?? action.replaceAll("_", " ").toLowerCase();
}

function auditEventDetail(event: AppState["auditEvents"][number]): string {
  const metadata = event.metadata ?? {};
  const parts = [`${event.entityType} #${event.entityId}`];
  const fields: [string, unknown][] = [
    ["Verfasser", metadata.author],
    ["Text", metadata.text],
    ["Bild", metadata.hadPhoto],
    ["Name", metadata.name],
    ["Alt", metadata.oldTitle],
    ["Neu", metadata.title],
    ["Datum", metadata.date],
    ["Schicht", metadata.shift],
    ["Rolle", metadata.role],
    ["Status", metadata.active],
    ["Schicht-ID", metadata.currentShiftId],
    ["Anzahl", metadata.closedCount ?? metadata.count],
    ["Grund", metadata.reason],
    ["Ersatz", metadata.replacementName],
    ["Ring", metadata.releasedRingNumber],
  ];
  for (const [label, value] of fields) {
    if (value === undefined || value === null || value === "") continue;
    parts.push(
      `${label}: ${typeof value === "boolean" ? (value ? "aktiv" : "inaktiv") : String(value)}`,
    );
  }
  if (Array.isArray(metadata.userIds) && metadata.userIds.length) {
    parts.push(`${metadata.userIds.length} Personen`);
  }
  if (Array.isArray(metadata.taskIds) && metadata.taskIds.length) {
    parts.push(`${metadata.taskIds.length} Aufgaben`);
  }
  return parts.join(" · ");
}
