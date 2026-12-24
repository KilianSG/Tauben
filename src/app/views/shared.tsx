"use client";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { getStaffingStatus, type ShiftRecord } from "@/domain/operations";

const statusText = {
  EMPTY: "Unbesetzt",
  UNDERSTAFFED: "Unterbesetzt",
  COVERED: "Besetzt",
  COMPLETED: "Abgeschlossen",
} as const;

export function Heading({
  eyebrow,
  title,
  action,
}: {
  eyebrow: string;
  title: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
      </div>
      {action && <div className="heading-action">{action}</div>}
    </div>
  );
}
export function Metric({
  icon,
  label,
  value,
  tone,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  tone: string;
  onClick: () => void;
}) {
  return (
    <button className="metric-card" onClick={onClick}>
      <span className={`metric-icon metric-${tone}`}>{icon}</span>
      <span className="metric-label">{label}</span>
      <strong className="metric-value">{value}</strong>
      <ArrowRight className="metric-link-icon" size={14} />
    </button>
  );
}
export function Status({ shift }: { shift: ShiftRecord }) {
  const status = getStaffingStatus(shift);
  return (
    <span className={`status status-${status.toLowerCase()}`}>
      <i />
      {statusText[status]}
    </span>
  );
}

export function Empty({ title }: { title: string }) {
  return (
    <div className="empty-state">
      <span className="empty-state-icon" aria-hidden="true">
        ✓
      </span>
      <strong>{title}</strong>
    </div>
  );
}
