"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  MessageSquareText,
  Plus,
  Send,
} from "lucide-react";
import type { AppState } from "@/lib/initial-data";
import {
  getStaffingStatus,
  isShiftAvailableForSelfAssignment,
  type ShiftRecord,
} from "@/domain/operations";
import { formatShortDate, formatTime, initials, todayKey } from "@/lib/format";
import { Empty, Heading, Status } from "./shared";
import { getShiftHandovers, getShiftTasks } from "./view-data";

export default function SchedulePage({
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
  onSendHandover,
  targetShiftId,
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
  onSendHandover: (shiftId: string, text: string) => void;
  targetShiftId?: string;
}) {
  useEffect(() => {
    if (!targetShiftId) return;
    const element = document.getElementById(`shift-${targetShiftId}`);
    element?.scrollIntoView({ behavior: "smooth", block: "center" });
    element?.focus({ preventScroll: true });
  }, [targetShiftId, groups]);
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
                  <small>{formatShortDate(date)}</small>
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
                      id={`shift-${shift.id}`}
                      tabIndex={-1}
                      key={shift.id}
                      className={`shift-card shift-${status.toLowerCase()} ${targetShiftId === shift.id ? "shift-card-target" : ""}`}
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
                          {notes.length > 0 && (
                            <div className="shift-handover-list">
                              <h4>
                                <MessageSquareText size={14} />
                                Übergaben
                              </h4>
                              {notes.map((note) => (
                                <div
                                  key={note.id}
                                  className="shift-handover-item"
                                >
                                  <strong>{note.author}</strong>
                                  <p>{note.text}</p>
                                  <small>{formatTime(note.createdAt)}</small>
                                </div>
                              ))}
                            </div>
                          )}
                          {(isAdmin || assigned) && (
                            <ShiftHandoverComposer
                              shiftId={shift.id}
                              onSend={onSendHandover}
                            />
                          )}
                        </div>
                      </details>
                      {notes.length > 0 && (
                        <div className="shift-handover-preview">
                          <MessageSquareText size={13} />
                          {notes[notes.length - 1].text}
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

function ShiftHandoverComposer({
  shiftId,
  onSend,
}: {
  shiftId: string;
  onSend: (shiftId: string, text: string) => void;
}) {
  const [text, setText] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = text.trim();
    if (value.length < 2) return;
    onSend(shiftId, value);
    setText("");
  }

  return (
    <form className="shift-handover-composer" onSubmit={submit}>
      <label htmlFor={`handover-${shiftId}`}>Neue Übergabe</label>
      <div>
        <textarea
          id={`handover-${shiftId}`}
          rows={2}
          required
          minLength={2}
          maxLength={1000}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Was soll die nächste Schicht wissen?"
        />
        <button
          className="icon-button"
          type="submit"
          aria-label="Übergabe senden"
          disabled={text.trim().length < 2}
        >
          <Send size={16} />
        </button>
      </div>
    </form>
  );
}
