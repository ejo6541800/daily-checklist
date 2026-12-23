import { START_DATE_KEY, addDays, daysInMonth, eachDateKey, toDateKey } from "./dates";
import { isRestDayResolved, resolveDayPlan } from "./schedule";
import type { CheckMap, ScheduleOverrides, TaskItem } from "./types";

type Schedule = ScheduleOverrides | null | undefined;

export function isDayComplete(dateKey: string, checks: CheckMap, schedule?: Schedule): boolean {
  const plan = resolveDayPlan(dateKey, schedule);
  if (!plan || plan.tasks.length === 0) return false;
  return plan.tasks.every((task) => checks[dateKey]?.[task.id]);
}

export function completedTaskCount(dateKey: string, checks: CheckMap, schedule?: Schedule): number {
  const plan = resolveDayPlan(dateKey, schedule);
  if (!plan) return 0;
  return plan.tasks.filter((task) => checks[dateKey]?.[task.id]).length;
}

/**
 * Current streak as of today:
 * - if today is complete or a rest/travel day, count back from today;
 * - otherwise count back from yesterday (today is still in progress).
 * Rest/travel days bridge the streak without adding to it.
 */
export function computeStreakDays(todayKey: string, checks: CheckMap, schedule?: Schedule): number {
  let cursor = todayKey;

  if (!isRestDayResolved(cursor, schedule) && !isDayComplete(cursor, checks, schedule)) {
    cursor = addDays(cursor, -1);
  }

  let streak = 0;
  while (cursor >= START_DATE_KEY) {
    if (isRestDayResolved(cursor, schedule)) {
      cursor = addDays(cursor, -1);
      continue;
    }
    if (isDayComplete(cursor, checks, schedule)) {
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
  schedule?: Schedule,
): string[] {
  const prefix = `${year}-${String(month).padStart(2, "0")}-`;
  return Object.keys(checks)
    .filter((dateKey) => dateKey.startsWith(prefix) && isDayComplete(dateKey, checks, schedule))
    .sort();
}

export interface MonthStats {
  completedDays: number;
  scheduledDays: number;
  completionRate: number;
  taskCounts: Array<{ id: string; title: string; count: number; scheduled: number }>;
}

/** Stats for a month, counting days from the later of the 1st / start date up to min(today, month end). */
export function monthStats(
  year: number,
  month: number,
  todayKey: string,
  checks: CheckMap,
  schedule?: Schedule,
): MonthStats {
  const first = toDateKey(year, month, 1);
  const last = toDateKey(year, month, daysInMonth(year, month));
  const from = first < START_DATE_KEY ? START_DATE_KEY : first;
  const to = last < todayKey ? last : todayKey;
  let completedDays = 0;
  let scheduledDays = 0;
  const counts = new Map<string, { id: string; title: string; count: number; scheduled: number }>();

  if (from <= to) {
    for (const key of eachDateKey(from, to)) {
      if (isRestDayResolved(key, schedule)) continue;
      const plan = resolveDayPlan(key, schedule);
      if (!plan || plan.tasks.length === 0) continue;
      scheduledDays += 1;
      if (isDayComplete(key, checks, schedule)) completedDays += 1;
    }
  }

  // Per-task counts across the whole month (including future checked days, if any).
  if (first <= last) {
    for (const key of eachDateKey(first, last)) {
      const plan = resolveDayPlan(key, schedule);
      if (!plan) continue;
      const all: TaskItem[] = [...plan.tasks];
      for (const task of all) {
        const entry = counts.get(task.id) ?? { id: task.id, title: task.title, count: 0, scheduled: 0 };
        entry.scheduled += 1;
        if (checks[key]?.[task.id]) entry.count += 1;
        counts.set(task.id, entry);
      }
    }
  }

  const order = ["cats", "dishes", "laundry-trash", "vacuum", "wash-clothes", "mop", "bathroom", "bedding"];
  const taskCounts = [...counts.values()].sort((a, b) => {
    const ia = order.indexOf(a.id);
    const ib = order.indexOf(b.id);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });

  return {
    completedDays,
    scheduledDays,
    completionRate: scheduledDays === 0 ? 0 : Math.round((completedDays / scheduledDays) * 100),
    taskCounts,
  };
}
