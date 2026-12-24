"use client";
import Image from "next/image";
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Check,
  ClipboardList,
  Feather,
  HeartPulse,
  MessageSquareText,
  Plus,
  Clock3,
} from "lucide-react";
import type { AppState } from "@/lib/initial-data";
import type { ShiftRecord, TaskRecord } from "@/domain/operations";
import { formatShortDate } from "@/lib/format";
import { compressPhoto } from "@/lib/image-upload";
import { Empty, Heading, Metric, Status } from "./shared";
import { TaskRow } from "./tasks-page";
import { getShiftHandovers } from "./view-data";
type Page = "home" | "schedule" | "tasks" | "care" | "admin";

export default function DashboardPage(props: {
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
