export const TIME_ZONE = "Asia/Taipei";
export const START_DATE_KEY = "2026-12-17";
export const LAST_PLANNED_DATE_KEY = "2026-12-31";
export const TRAVEL_DATES = new Set<string>([
  "2026-12-25",
  "2026-12-26",
  "2026-12-27",
]);
export const WEEKDAY_HEADERS = ["日", "一", "二", "三", "四", "五", "六"];
export const WEEKDAY_LABELS = ["週日", "週一", "週二", "週三", "週四", "週五", "週六"];

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isDateKey(value: string): boolean {
  if (!DATE_KEY_RE.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const utc = Date.UTC(year, month - 1, day);
  const date = new Date(utc);
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function parseDateKey(dateKey: string): { year: number; month: number; day: number } {
  const [year, month, day] = dateKey.split("-").map(Number);
  return { year, month, day };
}

export function toDateKey(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function addDays(dateKey: string, days: number): string {
  const { year, month, day } = parseDateKey(dateKey);
  const utc = Date.UTC(year, month - 1, day + days);
  const date = new Date(utc);
  return toDateKey(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

export function diffDays(fromKey: string, toKey: string): number {
  const from = parseDateKey(fromKey);
  const to = parseDateKey(toKey);
  const fromUtc = Date.UTC(from.year, from.month - 1, from.day);
  const toUtc = Date.UTC(to.year, to.month - 1, to.day);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

export function weekdayIndex(dateKey: string): number {
  const { year, month, day } = parseDateKey(dateKey);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function taipeiToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function compareDateKeys(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function maxDateKey(a: string, b: string): string {
  return a >= b ? a : b;
}

export function minDateKey(a: string, b: string): string {
  return a <= b ? a : b;
}

export function eachDateKey(fromKey: string, toKey: string): string[] {
  const keys: string[] = [];
  let cursor = fromKey;
  while (cursor <= toKey) {
    keys.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return keys;
}

export function monthStart(year: number, month: number): string {
  return toDateKey(year, month, 1);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const utc = Date.UTC(year, month - 1 + delta, 1);
  const date = new Date(utc);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 };
}

export function formatShortDate(dateKey: string): string {
  const { month, day } = parseDateKey(dateKey);
  return `${month}/${day}`;
}

export function formatDateText(dateKey: string): string {
  const { month, day } = parseDateKey(dateKey);
  return `${month} 月 ${day} 日 · ${WEEKDAY_LABELS[weekdayIndex(dateKey)]}`;
}

export function dateBarLabel(dateKey: string, todayKey: string): string {
  const shortDate = formatShortDate(dateKey);
  if (dateKey === todayKey) return `今天 ${shortDate}`;
  if (dateKey === addDays(todayKey, 1)) return `明天 ${shortDate}`;
  return `${WEEKDAY_LABELS[weekdayIndex(dateKey)]} ${shortDate}`;
}
