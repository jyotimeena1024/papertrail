const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function parseUtcDate(date: string): Date {
  if (!ISO_DATE_RE.test(date)) {
    throw new Error(`Invalid date format: ${date}`);
  }
  const [year, month, day] = date.split("-").map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    throw new Error(`Invalid calendar date: ${date}`);
  }
  return dt;
}

function toIsoDate(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function isValidIsoDate(date: string): boolean {
  try {
    parseUtcDate(date);
    return true;
  } catch {
    return false;
  }
}

export function addWorkingDays(date: string, n: number): string {
  const current = parseUtcDate(date);
  let remaining = Math.abs(n);
  const step = n >= 0 ? 1 : -1;

  while (remaining > 0) {
    current.setUTCDate(current.getUTCDate() + step);
    const day = current.getUTCDay();
    if (day !== 0 && day !== 6) {
      remaining -= 1;
    }
  }
  return toIsoDate(current);
}

export function workingDaysBetween(from: string, to: string): number {
  if (from === to) return 0;
  const start = parseUtcDate(from);
  const end = parseUtcDate(to);
  const forward = start < end;
  const cursor = new Date(forward ? start : end);
  const target = forward ? end : start;
  let count = 0;

  while (cursor < target) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) {
      count += 1;
    }
  }
  return forward ? count : -count;
}

export function formatDisplayDate(date: string): string {
  const dt = parseUtcDate(date);
  return `${dt.getUTCDate()} ${MONTHS[dt.getUTCMonth()]} ${dt.getUTCFullYear()}`;
}

export function formatUtcDateTime(value: Date | string): string {
  const dt = typeof value === "string" ? new Date(value) : value;
  const d = dt.getUTCDate();
  const m = MONTHS[dt.getUTCMonth()];
  const y = dt.getUTCFullYear();
  const hh = String(dt.getUTCHours()).padStart(2, "0");
  const mm = String(dt.getUTCMinutes()).padStart(2, "0");
  return `${d} ${m} ${y}, ${hh}:${mm} UTC`;
}
