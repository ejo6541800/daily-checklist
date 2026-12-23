import { START_DATE_KEY, addDays } from "./dates";
import { getDayPlan, isTravelDate } from "./plans";
import type { CheckMap } from "./types";

export function isDayComplete(dateKey: string, checks: CheckMap): boolean {
  const plan = getDayPlan(dateKey);
  if (!plan || plan.tasks.length === 0) return false;
  return plan.tasks.every((task) => checks[dateKey]?.[task.id]);
}

export function completedTaskCount(dateKey: string, checks: CheckMap): number {
  const plan = getDayPlan(dateKey);
  if (!plan) return 0;
  return plan.tasks.filter((task) => checks[dateKey]?.[task.id]).length;
}

export function computeStreakDays(todayKey: string, checks: CheckMap): number {
  let cursor = todayKey;

  if (!isTravelDate(cursor) && !isDayComplete(cursor, checks)) {
    cursor = addDays(cursor, -1);
  }

  let streak = 0;
  while (cursor >= START_DATE_KEY) {
    if (isTravelDate(cursor)) {
      cursor = addDays(cursor, -1);
      continue;
    }
    if (isDayComplete(cursor, checks)) {
      streak += 1;
      cursor = addDays(cursor, -1);
      continue;
    }
    break;
  }

  return streak;
}

export function completedDaysInMonth(
  year: number,
  month: number,
  checks: CheckMap,
): string[] {
  const prefix = `${year}-${String(month).padStart(2, "0")}-`;
  return Object.keys(checks)
    .filter((dateKey) => dateKey.startsWith(prefix) && isDayComplete(dateKey, checks))
    .sort();
}
