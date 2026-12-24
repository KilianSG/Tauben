"use client";

import { useState, type FormEvent } from "react";
import { formatShortDate, initials } from "@/lib/format";
import type { ShiftRecord } from "@/domain/operations";
import type { TeamMember } from "@/lib/initial-data";

export default function AdminAssignmentPanel({
  groups,
  team,
  onSave,
}: {
  groups: [string, ShiftRecord[]][];
  team: TeamMember[];
  onSave: (shiftId: string, userIds: string[]) => void;
}) {
  const activeTeam = team.filter((member) => member.active);
  return (
    <section className="panel assignment-admin-panel">
      <div className="panel-heading">
        <div>
          <div className="eyebrow">ADMINISTRATION</div>
          <h2>Schichtbesetzungen bearbeiten</h2>
        </div>
      </div>
      <div className="assignment-admin-list">
        {groups
          .flatMap(([, shifts]) => shifts)
          .map((shift) => (
            <ShiftAssignmentEditor
              key={shift.id}
              shift={shift}
              team={activeTeam}
              onSave={onSave}
            />
          ))}
      </div>
    </section>
  );
}

function ShiftAssignmentEditor({
  shift,
  team,
  onSave,
}: {
  shift: ShiftRecord;
  team: TeamMember[];
  onSave: (shiftId: string, userIds: string[]) => void;
}) {
  const [selected, setSelected] = useState<string[]>(
    shift.assignments.map((person) => person.userId),
  );
  const [dirty, setDirty] = useState(false);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave(shift.id, selected);
    setDirty(false);
  }
  return (
    <form className="assignment-admin-row" onSubmit={submit}>
      <div className="assignment-admin-title">
        <strong>
          {formatShortDate(shift.date)} · {shift.typeName}
        </strong>
        <span>
          {selected.length}/{shift.minimumStaff} Personen
        </span>
      </div>
      <div className="assignment-admin-checks">
        {team.map((member) => (
          <label key={member.id}>
            <input
              type="checkbox"
              checked={selected.includes(member.id)}
              onChange={(event) => {
                setDirty(true);
                setSelected((current) =>
                  event.target.checked
                    ? [...current, member.id]
                    : current.filter((id) => id !== member.id),
                );
              }}
            />
            <span className="avatar avatar-tiny avatar-sage">
              {initials(member.name)}
            </span>
            {member.name}
          </label>
        ))}
      </div>
      <button className="button button-secondary" disabled={!dirty}>
        Besetzung speichern
      </button>
    </form>
  );
}
