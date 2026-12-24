export const dateFormatter = new Intl.DateTimeFormat("de-DE", {
    weekday: "long",
    day: "numeric",
    month: "long",
});

export const shortDateFormatter = new Intl.DateTimeFormat("de-DE", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
});

export function formatDate(value: string | Date): string {
    return dateFormatter.format(typeof value === "string" ? new Date(`${value}T12:00:00`) : value);
}

export function formatShortDate(value: string): string {
    return shortDateFormatter.format(new Date(`${value}T12:00:00`));
}

export function initials(name: string): string {
    return name.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("");
}

export function todayKey(date = new Date()): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
