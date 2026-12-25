"use client";

import { useEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import {
  Bird,
  CheckCircle2,
  ClipboardCheck,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import type { AppState, CareCaseRecord } from "@/lib/initial-data";
import { formatShortDate, todayKey } from "@/lib/format";
import { compressPhoto } from "@/lib/image-upload";

type CareRuleInput = {
  localId: string;
  id?: string;
  shiftTypeId: string;
  title: string;
  description: string;
};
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
type CareCaseUpdate = {
  careCaseId: string;
  reason: string;
  careNotes?: string;
  plannedEndOn?: string;
  rules: CareRuleInput[];
};

export default function CarePage({
  state,
  isAdmin,
  onCreate,
  onUpdate,
  onEnd,
  onPhotoError,
  onCreatePigeon,
}: {
  state: AppState;
  isAdmin: boolean;
  onCreate: (input: CareCaseInput) => void;
  onUpdate: (input: CareCaseUpdate) => void;
  onEnd: (id: string) => void;
  onPhotoError: (message: string) => void;
  onCreatePigeon: (input: {
    name: string;
    ringNumber?: string;
  }) => Promise<{ id: string }>;
}) {
  const active = state.careCases.filter((care) => care.status === "ACTIVE");
  const ended = state.careCases.filter((care) => care.status === "ENDED");
  const activePigeons = state.pigeons.filter((pigeon) => pigeon.active);
  const activeShiftTypes = state.shiftTypes.filter((type) => type.active);
  const [formOpen, setFormOpen] = useState(false);
  const [lightbox, setLightbox] = useState<{
    src: string;
    alt: string;
  }>();
  const [pigeonId, setPigeonId] = useState(activePigeons[0]?.id ?? "");
  const [startsOn, setStartsOn] = useState(todayKey());
  const [plannedEndOn, setPlannedEndOn] = useState("");
  const [reason, setReason] = useState("");
  const [careNotes, setCareNotes] = useState("");
  const [carePhoto, setCarePhoto] = useState<string | undefined>();
  const [newPigeonOpen, setNewPigeonOpen] = useState(false);
  const [newPigeonName, setNewPigeonName] = useState("");
  const [newRingNumber, setNewRingNumber] = useState("");
  const [rules, setRules] = useState<CareRuleInput[]>([
    {
      localId: "rule-1",
      shiftTypeId: activeShiftTypes[0]?.id ?? "",
      title: "",
      description: "",
    },
  ]);

  useEffect(() => {
    if (!lightbox) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLightbox(undefined);
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [lightbox]);

  function updateRule(localId: string, patch: Partial<CareRuleInput>) {
    setRules((current) =>
      current.map((rule) =>
        rule.localId === localId ? { ...rule, ...patch } : rule,
      ),
    );
  }

  async function submitCareCase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    let selectedPigeonId = pigeonId;
    let pigeonSnapshot: { name: string; ringNumber?: string } | undefined;
    if (newPigeonOpen) {
      const name = newPigeonName.trim();
      if (!name) return;
      pigeonSnapshot = {
        name,
        ringNumber: newRingNumber.trim() || undefined,
      };
      const created = await onCreatePigeon(pigeonSnapshot);
      selectedPigeonId = created.id;
    }
    if (
      !selectedPigeonId ||
      !rules.length ||
      rules.some((rule) => !rule.shiftTypeId || rule.title.trim().length < 2)
    )
      return;
    onCreate({
      pigeonId: selectedPigeonId,
      pigeonSnapshot,
      startsOn,
      plannedEndOn: plannedEndOn || undefined,
      reason: reason.trim(),
      careNotes: careNotes.trim() || undefined,
      photoDataUrl: carePhoto,
      rules: rules.map((rule) => ({
        shiftTypeId: rule.shiftTypeId,
        title: rule.title.trim(),
        description: rule.description.trim() || undefined,
        startDate: startsOn,
        endDate: plannedEndOn || undefined,
      })),
    });
    setFormOpen(false);
    setReason("");
    setCareNotes("");
    setCarePhoto(undefined);
    setNewPigeonOpen(false);
    setNewPigeonName("");
    setNewRingNumber("");
    setRules([
      {
        localId: crypto.randomUUID(),
        shiftTypeId: activeShiftTypes[0]?.id ?? "",
        title: "",
        description: "",
      },
    ]);
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">FÜR DIE KRANKEN TAUBSIS</div>
          <h1>Pflegestation</h1>
        </div>
        {isAdmin && (
          <button
            className="button button-primary"
            onClick={() => setFormOpen((open) => !open)}
          >
            <Plus size={16} />
            Pflegefall anlegen
          </button>
        )}
      </div>
      {formOpen && isAdmin && (
        <form className="config-form care-form" onSubmit={submitCareCase}>
          <label>
            Taube
            {newPigeonOpen ? (
              <div className="inline-pigeon-select">
                <input
                  autoFocus
                  aria-label="Name der neuen Taube"
                  required
                  minLength={1}
                  maxLength={100}
                  value={newPigeonName}
                  onChange={(event) => setNewPigeonName(event.target.value)}
                  placeholder="Name"
                />
                <span className="inline-pigeon-ring">
                  <b>#</b>
                  <input
                    aria-label="Ringnummer"
                    maxLength={40}
                    value={newRingNumber}
                    onChange={(event) => setNewRingNumber(event.target.value)}
                    placeholder=""
                  />
                </span>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Neue Taube abbrechen"
                  onClick={() => {
                    setNewPigeonOpen(false);
                    setNewPigeonName("");
                    setNewRingNumber("");
                  }}
                >
                  <X size={15} />
                </button>
              </div>
            ) : (
              <select
                required
                value={pigeonId}
                onChange={(event) => {
                  if (event.target.value === "__new__") {
                    setNewPigeonOpen(true);
                    return;
                  }
                  setPigeonId(event.target.value);
                }}
              >
                <option value="__new__">＋ Neue Taube</option>
                {activePigeons.map((pigeon) => (
                  <option key={pigeon.id} value={pigeon.id}>
                    {pigeon.name}
                    {pigeon.ringNumber ? ` · Ring ${pigeon.ringNumber}` : ""}
                  </option>
                ))}
              </select>
            )}
          </label>
          <label>
            Beginn
            <input
              lang="de-DE"
              type="date"
              required
              min={todayKey()}
              value={startsOn}
              onChange={(event) => setStartsOn(event.target.value)}
            />
          </label>
          <label>
            Geplantes Ende (optional)
            <input
              lang="de-DE"
              type="date"
              min={startsOn}
              value={plannedEndOn}
              onChange={(event) => setPlannedEndOn(event.target.value)}
            />
          </label>
          <label>
            Grund
            <input
              required
              minLength={2}
              maxLength={500}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Was ist der Grund...?"
            />
          </label>
          <label className="care-form-wide">
            Pflegehinweise
            <textarea
              rows={4}
              maxLength={2000}
              value={careNotes}
              onChange={(event) => setCareNotes(event.target.value)}
              placeholder="Optional"
            />
          </label>
          <section className="care-photo-picker care-form-wide">
            <label htmlFor="care-photo">Foto zur Erkennung (optional)</label>
            <input
              id="care-photo"
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file)
                  void compressPhoto(file)
                    .then(setCarePhoto)
                    .catch((error: unknown) =>
                      onPhotoError(
                        error instanceof Error
                          ? error.message
                          : "Foto konnte nicht geladen werden.",
                      ),
                    );
              }}
            />
            {carePhoto && (
              <div className="photo-preview">
                <Image
                  src={carePhoto}
                  alt="Vorschau des Erkennungsfotos"
                  width={640}
                  height={480}
                  unoptimized
                />
                <button
                  type="button"
                  className="table-action"
                  onClick={() => setCarePhoto(undefined)}
                >
                  Foto entfernen
                </button>
              </div>
            )}
          </section>
          <section className="care-rule-fields care-form-wide">
            <div className="care-rule-heading">
              <strong>Wiederkehrende Pflegeaufgaben</strong>
              <button
                type="button"
                className="button button-secondary"
                onClick={() =>
                  setRules((current) => [
                    ...current,
                    {
                      localId: crypto.randomUUID(),
                      shiftTypeId: activeShiftTypes[0]?.id ?? "",
                      title: "",
                      description: "",
                    },
                  ])
                }
              >
                <Plus size={14} />
                Aufgabe hinzufügen
              </button>
            </div>
            {rules.map((rule, index) => (
              <div className="care-rule-row" key={rule.localId}>
                <span className="care-rule-number">{index + 1}</span>
                <label>
                  Betroffene Schicht
                  <select
                    required
                    value={rule.shiftTypeId}
                    onChange={(event) =>
                      updateRule(rule.localId, {
                        shiftTypeId: event.target.value,
                      })
                    }
                  >
                    {activeShiftTypes.map((type) => (
                      <option key={type.id} value={type.id}>
                        {type.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Aufgabe
                  <input
                    required
                    minLength={2}
                    maxLength={120}
                    value={rule.title}
                    onChange={(event) =>
                      updateRule(rule.localId, { title: event.target.value })
                    }
                    placeholder="Vom Team festgelegte Aufgabe"
                  />
                </label>
                <label>
                  Zusatzhinweis
                  <input
                    maxLength={1000}
                    value={rule.description}
                    onChange={(event) =>
                      updateRule(rule.localId, {
                        description: event.target.value,
                      })
                    }
                    placeholder="Optional"
                  />
                </label>
                {rules.length > 1 && (
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Pflegeaufgabe entfernen"
                    onClick={() =>
                      setRules((current) =>
                        current.filter((item) => item.localId !== rule.localId),
                      )
                    }
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            ))}
          </section>
          <div className="form-actions">
            <button
              type="button"
              className="button button-ghost"
              onClick={() => setFormOpen(false)}
            >
              Abbrechen
            </button>
            <button
              className="button button-primary"
              disabled={
                (!newPigeonOpen && !activePigeons.length) ||
                !activeShiftTypes.length
              }
            >
              Pflegefall speichern
            </button>
          </div>
          {(!activePigeons.length || !activeShiftTypes.length) && (
            <p className="form-hint">
              Für einen Pflegefall wird mindestens eine aktive Taube und
              Schichtart benötigt.
            </p>
          )}
        </form>
      )}
      <div className="care-case-grid">
        {active.map((care) => (
          <article
            className="care-case-card"
            id={`pigeon-${care.pigeonId ?? care.pigeon}`}
            key={care.id}
          >
            <div className="care-case-top">
              {care.photoDataUrl ? (
                <button
                  type="button"
                  className="care-photo-button"
                  aria-label={`Foto von ${care.pigeon} vergrößern`}
                  onClick={() =>
                    setLightbox({
                      src: care.photoDataUrl!,
                      alt: `Erkennungsfoto von ${care.pigeon}`,
                    })
                  }
                >
                  <Image
                    className="care-case-avatar"
                    src={care.photoDataUrl}
                    alt={`Erkennungsfoto von ${care.pigeon}`}
                    width={112}
                    height={112}
                    unoptimized
                  />
                </button>
              ) : (
                <span className="pigeon-avatar">
                  <Bird size={23} />
                </span>
              )}
              <div className="care-case-identity">
                <h2>{care.pigeon}</h2>
                <p>Ring {care.ringNumber}</p>
              </div>
              <span className="care-active-label">
                <i />
                Aktiv
              </span>
            </div>
            <p className="care-reason">{care.reason}</p>
            <div className="care-date-row">
              <span>
                Beginn <strong>{formatShortDate(care.startedAt)}</strong>
              </span>
              {care.endsAt && (
                <span>
                  Bis <strong>{formatShortDate(care.endsAt)}</strong>
                </span>
              )}
            </div>
            <details className="care-case-details">
              <summary>Details & Aufgaben</summary>
              <div className="care-case-details-content">
                {care.careNotes && (
                  <div className="care-note-block">
                    <strong>Pflegehinweise</strong>
                    <p>{care.careNotes}</p>
                  </div>
                )}
                <ul className="care-task-list">
                  {care.careTasks.map((task) => (
                    <li key={task}>
                      <CheckCircle2 size={16} />
                      {task}
                    </li>
                  ))}
                </ul>
                {isAdmin && (
                  <>
                    <CareCaseEditControl
                      care={care}
                      onUpdate={onUpdate}
                      shiftTypes={state.shiftTypes}
                    />
                    <button
                      className="button button-full button-outline"
                      onClick={() => onEnd(care.id)}
                    >
                      Pflegefall beenden
                    </button>
                  </>
                )}
              </div>
            </details>
          </article>
        ))}
        {active.length === 0 && (
          <div className="empty-state">
            <span>
              <ClipboardCheck size={21} />
            </span>
            <strong>Keine aktiven Pflegefälle</strong>
          </div>
        )}
      </div>
      {lightbox && (
        <div
          className="photo-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.alt}
          onClick={() => setLightbox(undefined)}
        >
          <button
            type="button"
            className="photo-lightbox-close"
            aria-label="Foto schließen"
            onClick={() => setLightbox(undefined)}
          >
            <X size={22} />
          </button>
          <Image
            src={lightbox.src}
            alt={lightbox.alt}
            width={1400}
            height={1000}
            unoptimized
            onClick={(event) => event.stopPropagation()}
          />
        </div>
      )}
      {ended.length > 0 && (
        <section className="panel closed-cases">
          <div className="closed-cases-heading">
            <div>
              <div className="eyebrow">ARCHIV</div>
              <h2>Beendete Pflegefälle</h2>
            </div>
            <span>{ended.length}</span>
          </div>
          <div className="closed-case-list">
            {ended.map((care) => {
              const activePigeon = activePigeons.find(
                (pigeon) =>
                  pigeon.name === care.pigeon &&
                  (care.ringNumber === "Nicht hinterlegt"
                    ? !pigeon.ringNumber
                    : pigeon.ringNumber === care.ringNumber),
              );
              const activeCareCase = active.find(
                (item) => item.pigeonId === activePigeon?.id,
              );
              return (
                <article className="closed-case-row" key={care.id}>
                  <div className="closed-case-pigeon">
                    <span className="pigeon-avatar">
                      <Bird size={18} />
                    </span>
                    <div>
                      <strong>{care.pigeon}</strong>
                      <small>Ring {care.ringNumber}</small>
                    </div>
                  </div>
                  <div className="closed-case-dates">
                    <span>
                      Beginn <strong>{formatShortDate(care.startedAt)}</strong>
                    </span>
                    <span>
                      Ende{" "}
                      <strong>
                        {care.endedAt ? formatShortDate(care.endedAt) : "—"}
                      </strong>
                    </span>
                  </div>
                  <p>{care.reason}</p>
                  {activePigeon && activeCareCase ? (
                    <button
                      type="button"
                      className="table-action"
                      onClick={() => {
                        const target = document.getElementById(
                          `pigeon-${activeCareCase.pigeonId}`,
                        );
                        target?.scrollIntoView({
                          behavior: "smooth",
                          block: "center",
                        });
                      }}
                    >
                      Aktive Taube ansehen
                    </button>
                  ) : (
                    <span className="closed-case-inactive">
                      {activePigeon
                        ? "Taube aktiv · kein aktueller Pflegefall"
                        : "Taube nicht aktiv"}
                    </span>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}

function CareCaseEditControl({
  care,
  onUpdate,
  shiftTypes,
}: {
  care: CareCaseRecord;
  onUpdate: (input: CareCaseUpdate) => void;
  shiftTypes: AppState["shiftTypes"];
}) {
  const [reason, setReason] = useState(care.reason);
  const [notes, setNotes] = useState(care.careNotes);
  const [plannedEndOn, setPlannedEndOn] = useState(care.endsAt ?? "");
  const [rules, setRules] = useState<CareRuleInput[]>(
    care.rules.map((rule) => ({
      localId: rule.id,
      id: rule.id,
      shiftTypeId: rule.shiftTypeId,
      title: rule.title,
      description: rule.description ?? "",
    })),
  );
  return (
    <details className="care-edit-control">
      <summary>Pflegefall bearbeiten</summary>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onUpdate({
            careCaseId: care.id,
            reason: reason.trim(),
            careNotes: notes.trim() || undefined,
            plannedEndOn: plannedEndOn || undefined,
            rules,
          });
        }}
      >
        <label>
          Grund
          <input
            required
            minLength={2}
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </label>
        <label>
          Pflegehinweise
          <textarea
            maxLength={2000}
            rows={3}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
        </label>
        <label>
          Geplantes Ende
          <input
            lang="de-DE"
            type="date"
            min={care.startedAt}
            value={plannedEndOn}
            onChange={(event) => setPlannedEndOn(event.target.value)}
          />
        </label>
        <section className="care-rule-fields">
          <div className="care-rule-heading">
            <strong>Wiederkehrende Aufgaben</strong>
            <button
              type="button"
              className="button button-secondary"
              onClick={() =>
                setRules((current) => [
                  ...current,
                  {
                    localId: crypto.randomUUID(),
                    shiftTypeId:
                      shiftTypes.find((type) => type.active)?.id ?? "",
                    title: "",
                    description: "",
                  },
                ])
              }
            >
              <Plus size={14} /> Aufgabe
            </button>
          </div>
          {rules.map((rule) => (
            <div className="care-rule-row" key={rule.localId}>
              <label>
                Schicht
                <select
                  required
                  value={rule.shiftTypeId}
                  onChange={(event) =>
                    setRules((current) =>
                      current.map((item) =>
                        item.localId === rule.localId
                          ? { ...item, shiftTypeId: event.target.value }
                          : item,
                      ),
                    )
                  }
                >
                  {shiftTypes
                    .filter(
                      (type) => type.active || type.id === rule.shiftTypeId,
                    )
                    .map((type) => (
                      <option key={type.id} value={type.id}>
                        {type.name}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Aufgabe
                <input
                  required
                  minLength={2}
                  maxLength={120}
                  value={rule.title}
                  onChange={(event) =>
                    setRules((current) =>
                      current.map((item) =>
                        item.localId === rule.localId
                          ? { ...item, title: event.target.value }
                          : item,
                      ),
                    )
                  }
                />
              </label>
              <label>
                Hinweis
                <input
                  maxLength={1000}
                  value={rule.description}
                  onChange={(event) =>
                    setRules((current) =>
                      current.map((item) =>
                        item.localId === rule.localId
                          ? { ...item, description: event.target.value }
                          : item,
                      ),
                    )
                  }
                />
              </label>
              {rules.length > 1 && (
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Pflegeaufgabe entfernen"
                  onClick={() =>
                    setRules((current) =>
                      current.filter((item) => item.localId !== rule.localId),
                    )
                  }
                >
                  <Trash2 size={15} />
                </button>
              )}
            </div>
          ))}
        </section>
        <button className="button button-secondary">
          Änderungen speichern
        </button>
      </form>
    </details>
  );
}
