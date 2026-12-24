"use client";

import { useState, type FormEvent } from "react";
import type { Priority } from "@/domain/operations";
import type {
  ShiftTypeRecord,
  TaskTemplateRecord,
  TeamMember,
} from "@/lib/initial-data";

const weekdays = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

export function EmployeeEditControl({
  employee,
  onSave,
}: {
  employee: TeamMember;
  onSave: (id: string, name: string) => void;
}) {
  const [name, setName] = useState(employee.name);
  return (
    <details className="inline-edit-control">
      <summary>Bearbeiten</summary>
      <form
        onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          onSave(employee.id, name.trim());
        }}
      >
        <label>
          Benutzername
          <input
            required
            minLength={2}
            maxLength={100}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <button className="button button-secondary">Speichern</button>
      </form>
    </details>
  );
}

export function ShiftTypeEditControl({
  shiftType,
  onSave,
}: {
  shiftType: ShiftTypeRecord;
  onSave: (shiftType: ShiftTypeRecord) => void;
}) {
  const [name, setName] = useState(shiftType.name);
  const [startsAt, setStartsAt] = useState(shiftType.startsAt);
  const [endsAt, setEndsAt] = useState(shiftType.endsAt);
  const [minimumStaff, setMinimumStaff] = useState(
    String(shiftType.minimumStaff),
  );
  const [sortOrder, setSortOrder] = useState(String(shiftType.sortOrder));
  return (
    <details className="inline-edit-control">
      <summary>Bearbeiten</summary>
      <form
        onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          onSave({
            ...shiftType,
            name: name.trim(),
            startsAt,
            endsAt,
            minimumStaff: Number(minimumStaff),
            sortOrder: Number(sortOrder),
          });
        }}
      >
        <label>
          Name
          <input
            required
            minLength={2}
            maxLength={60}
            value={name}
            onChange={(event) => setName(event.target.value)}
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
        <label>
          Reihenfolge
          <input
            required
            type="number"
            min={0}
            max={100}
            value={sortOrder}
            onChange={(event) => setSortOrder(event.target.value)}
          />
        </label>
        <button className="button button-secondary">Speichern</button>
      </form>
    </details>
  );
}

export function TaskTemplateEditControl({
  template,
  shiftTypes,
  onSave,
}: {
  template: TaskTemplateRecord;
  shiftTypes: ShiftTypeRecord[];
  onSave: (template: TaskTemplateRecord) => void;
}) {
  const [title, setTitle] = useState(template.title);
  const [description, setDescription] = useState(template.description ?? "");
  const [priority, setPriority] = useState<Priority>(template.priority);
  const [shiftTypeIds, setShiftTypeIds] = useState(template.shiftTypeIds);
  const [days, setDays] = useState(template.weekdays);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!shiftTypeIds.length) return;
    onSave({
      ...template,
      title: title.trim(),
      description: description.trim() || undefined,
      priority,
      shiftTypeIds,
      weekdays: days,
    });
  }
  return (
    <details className="inline-edit-control">
      <summary>Bearbeiten</summary>
      <form onSubmit={submit}>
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
            onChange={(event) => setPriority(event.target.value as Priority)}
          >
            <option value="LOW">Niedrig</option>
            <option value="NORMAL">Normal</option>
            <option value="HIGH">Hoch</option>
            <option value="URGENT">Dringend</option>
          </select>
        </label>
        <fieldset>
          <legend>Schichtarten</legend>
          {shiftTypes
            .filter((type) => type.active)
            .map((type) => (
              <label key={type.id}>
                <input
                  type="checkbox"
                  checked={shiftTypeIds.includes(type.id)}
                  onChange={(event) =>
                    setShiftTypeIds((current) =>
                      event.target.checked
                        ? [...current, type.id]
                        : current.filter((id) => id !== type.id),
                    )
                  }
                />
                {type.name}
              </label>
            ))}
        </fieldset>
        <fieldset>
          <legend>Wochentage (leer = täglich)</legend>
          {weekdays.map((day, index) => (
            <label key={day}>
              <input
                type="checkbox"
                checked={days.includes(index)}
                onChange={(event) =>
                  setDays((current) =>
                    event.target.checked
                      ? [...current, index]
                      : current.filter((value) => value !== index),
                  )
                }
              />
              {day}
            </label>
          ))}
        </fieldset>
        <button className="button button-secondary">Speichern</button>
      </form>
    </details>
  );
}
