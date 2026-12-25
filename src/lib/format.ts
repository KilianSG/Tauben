export const timeFormatter = new Intl.DateTimeFormat("de-DE", {
  hour: "2-digit",
  minute: "2-digit",
});

function europeanNumeric(value: string | Date): string {
  const date =
    typeof value === "string"
      ? new Date(value.length === 10 ? `${value}T12:00:00` : value)
      : value;
  return `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}/${date.getFullYear()}`;
}

export function formatDate(value: string | Date): string {
  const date =
    typeof value === "string" ? new Date(`${value}T12:00:00`) : value;
  const weekday = date.toLocaleDateString("de-DE", { weekday: "long" });
  return `${weekday}, ${europeanNumeric(date)}`;
}

export function formatShortDate(value: string): string {
  return europeanNumeric(value);
}

export function formatTime(value: string | Date): string {
  return timeFormatter.format(
    typeof value === "string" ? new Date(value) : value,
  );
}

export function formatDateTime(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return `${europeanNumeric(date)} ${timeFormatter.format(date)}`;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function todayKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
