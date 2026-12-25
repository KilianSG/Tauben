"use client";
import Image from "next/image";
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Check,
  Feather,
  MessageSquareText,
  Plus,
  Clock3,
} from "lucide-react";
import type { AppState } from "@/lib/initial-data";
import type { ShiftRecord, TaskRecord } from "@/domain/operations";
import { formatShortDate, formatTime, todayKey } from "@/lib/format";
import { compressPhoto } from "@/lib/image-upload";
import { Empty, Heading, Status } from "./shared";
import { TaskRow } from "./tasks-page";
import { getShiftHandovers } from "./view-data";
type Page = "home" | "schedule" | "tasks" | "care" | "admin";

export default function DashboardPage(props: {
  state: AppState;
  today: string;
  todayShifts: ShiftRecord[];
  nextShift?: ShiftRecord;
  myNextShift?: ShiftRecord;
  openTasks: TaskRecord[];
  underfilled: number;
  currentUserId: string;
  currentUserName: string;
  onNavigate: (page: Page | "communication") => void;
  onOpenShift: (shiftId: string) => void;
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
  const { state, today, todayShifts, nextShift, myNextShift, openTasks } =
    props;
  const completedMine = state.shifts.filter(
    (shift) =>
      shift.date <= today &&
      shift.assignments.some(
        (assignment) => assignment.userId === props.currentUserId,
      ) &&
      shift.date < today,
  ).length;
  const assignedThroughToday = state.shifts.filter(
    (shift) =>
      shift.date <= today &&
      shift.assignments.some(
        (assignment) => assignment.userId === props.currentUserId,
      ),
  ).length;
  const rosterEnd = new Date(`${today}T12:00:00`);
  rosterEnd.setDate(rosterEnd.getDate() + 3);
  const rosterEndKey = todayKey(rosterEnd);
  const upcomingRoster = state.shifts
    .filter((shift) => shift.date >= today && shift.date < rosterEndKey)
    .sort((a, b) =>
      `${a.date}-${a.startsAt}`.localeCompare(`${b.date}-${b.startsAt}`),
    );
  const gapEnd = new Date(`${today}T12:00:00`);
  gapEnd.setDate(gapEnd.getDate() + 15);
  const gapEndKey = todayKey(gapEnd);
  const nextUnderstaffed = state.shifts
    .filter(
      (shift) =>
        shift.date >= today &&
        shift.date < gapEndKey &&
        shift.assignments.length < shift.minimumStaff,
    )
    .sort((a, b) =>
      `${a.date}-${a.startsAt}`.localeCompare(`${b.date}-${b.startsAt}`),
    )[0];
  const urgent = openTasks
    .filter((task) => task.priority === "URGENT" || task.priority === "HIGH")
    .slice(0, 3);
  const displayedTasks = urgent.length ? urgent : openTasks.slice(0, 3);
  const notes = myNextShift
    ? getShiftHandovers(state, myNextShift).slice(-2).reverse()
    : state.handovers
        .filter((note) =>
          todayShifts.some((shift) => shift.id === note.shiftId),
        )
        .slice(0, 2);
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
      {completedMine > 0 && assignedThroughToday > 0 && (
        <section className="personal-progress-band">
          <span className="personal-progress-icon">
            <CalendarDays size={20} />
          </span>
          <div>
            <span>Meine Schichten</span>
            <strong>
              {completedMine} von {assignedThroughToday} absolviert
            </strong>
          </div>
          <div className="personal-progress-track" aria-hidden="true">
            <i
              style={{
                width: `${(completedMine / assignedThroughToday) * 100}%`,
              }}
            />
          </div>
        </section>
      )}
      <div className="dashboard-grid">
        <div className="dashboard-main-column">
          <section className="panel next-shift-panel">
            <div className="panel-heading">
              <div>
                <div className="eyebrow">ALS NÄCHSTES</div>
                <h2>Deine nächste Schicht</h2>
              </div>
              <span className="today-pill">
                {myNextShift?.date === today
                  ? "Heute"
                  : myNextShift
                    ? formatShortDate(myNextShift.date)
                    : ""}
              </span>
            </div>
            {myNextShift ? (
              <>
                <div className="next-shift-content">
                  <span className="large-clock">
                    <Clock3 size={19} />
                  </span>
                  <span className="next-shift-time">
                    <strong>
                      {myNextShift.startsAt}–{myNextShift.endsAt}
                    </strong>
                    <small>{myNextShift.typeName}</small>
                  </span>
                  <span className="next-shift-staff">
                    {myNextShift.assignments.length
                      ? myNextShift.assignments
                          .map((person) => person.name.split(" ")[0])
                          .join(", ")
                      : "Noch niemand eingetragen"}
                  </span>
                </div>
                <div className="shift-meta-row">
                  <Status shift={myNextShift} />
                  <span>
                    {myNextShift.assignments.length} /{" "}
                    {myNextShift.minimumStaff} Personen
                  </span>
                </div>
                <button
                  className="button button-joined"
                  onClick={() => props.onAssign(myNextShift.id)}
                >
                  <Check size={16} />
                  Eingetragen · austragen
                </button>
              </>
            ) : (
              <Empty title="Noch keine nächste Schicht eingetragen" />
            )}
          </section>
          <NextGapCard
            shift={nextUnderstaffed}
            onOpenShift={props.onOpenShift}
          />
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
                <div className="eyebrow">HEUTE + 2 TAGE</div>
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
              {upcomingRoster.map((shift) => (
                <div key={shift.id} className="today-shift-row">
                  <span className="mini-time">
                    {formatShortDate(shift.date).slice(0, 5)}
                  </span>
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
              {upcomingRoster.length === 0 && (
                <p className="muted-copy">Keine Schichten</p>
              )}
            </div>
            <button
              className="button button-full button-soft"
              onClick={() => props.onNavigate("schedule")}
            >
              Zum Schichtplan <ArrowRight size={15} />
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
                      {note.author} · {formatTime(note.createdAt)}
                    </small>
                  </div>
                ))
              : null}
            {props.handoverOpen ? (
              <form
                className="handover-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (myNextShift) props.onHandover(myNextShift.id);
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
      {state.careCases.some((care) => care.status === "ACTIVE") && (
        <section className="care-banner">
          <span>
            <Feather size={21} />
          </span>
          <div>
            <strong>Aktive Pflegefälle</strong>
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

function NextGapCard({
  shift,
  onOpenShift,
}: {
  shift?: ShiftRecord;
  onOpenShift: (shiftId: string) => void;
}) {
  return (
    <section className="panel next-gap-panel">
      <div className="panel-heading">
        <div>
          <div className="eyebrow">NÄCHSTE 14 TAGE</div>
          <h2>Nächste Lücke</h2>
        </div>
        <AlertTriangle size={19} />
      </div>
      {shift ? (
        <>
          <div className="next-gap-date">
            <strong>{formatShortDate(shift.date)}</strong>
            <span>
              {shift.startsAt} · {shift.typeName}
            </span>
          </div>
          <p>
            {shift.assignments.length}/{shift.minimumStaff} eingetragen
          </p>
          <button
            className="button button-full button-warm"
            onClick={() => onOpenShift(shift.id)}
          >
            Schicht ansehen <ArrowRight size={15} />
          </button>
        </>
      ) : (
        <div className="next-gap-clear">
          <Check size={22} />
          <strong>Alles gut besetzt</strong>
          <p>Für die nächsten 14 Tage gibt es keine Lücke.</p>
        </div>
      )}
    </section>
  );
}
