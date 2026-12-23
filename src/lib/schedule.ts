import {
  WEEKDAY_LABELS,
  addDays,
  eachDateKey,
  formatShortDate,
  isDateKey,
  parseDateKey,
  weekdayIndex,
} from "./dates";
import { generateDayPlan, getDayPlan, isTravelDate } from "./plans";
import type {
  DayOverride,
  DayPlan,
  OverrideTask,
  ScheduleOverrides,
  ScheduleRow,
  TaskItem,
} from "./types";

export const EMPTY_SCHEDULE: ScheduleOverrides = { days: {}, updatedAt: null };

export function normalizeSchedule(value: unknown): ScheduleOverrides {
  if (!value || typeof value !== "object") return { days: {}, updatedAt: null };
  const v = value as Partial<ScheduleOverrides>;
  const days: Record<string, DayOverride> = {};
  if (v.days && typeof v.days === "object") {
    for (const [key, day] of Object.entries(v.days)) {
      if (isDateKey(key) && day && typeof day === "object") days[key] = day;
    }
  }
  return { days, updatedAt: typeof v.updatedAt === "string" ? v.updatedAt : null };
}

function overrideTaskToItem(task: OverrideTask, fallbackTag: string): TaskItem {
  return {
    id: task.id,
    tag: task.badge?.trim() || fallbackTag,
    title: task.title,
    steps: task.detail ?? "",
    custom: true,
  };
}

export function formatReminder(reminderTime: string): string {
  const t = reminderTime.trim();
  if (!t) return "";
  if (t.includes("提醒") || t.includes("略過")) return t;
  return `${t} 提醒`;
}

export function reminderTimeOf(plan: DayPlan | null): string {
  if (!plan) return "";
  return plan.reminderText.replace(/\s*提醒$/, "");
}

/** Effective plan for a date after applying cloud schedule overrides. */
export function resolveDayPlan(
  dateKey: string,
  schedule: ScheduleOverrides | null | undefined,
): DayPlan | null {
  const base = getDayPlan(dateKey);
  if (!base) return null;
  const ov = schedule?.days?.[dateKey];
  const defaultTasks = base.travelNote ? generateDayPlan(dateKey, true).tasks : base.tasks;
  if (!ov) {
    return base.travelNote ? { ...base, defaultTasks, restLabel: "旅" } : { ...base, defaultTasks };
  }

  const defaultRest = Boolean(base.travelNote);
  const isRest = typeof ov.isRestDay === "boolean" ? ov.isRestDay : defaultRest;

  let tasks: TaskItem[] = [];
  if (!isRest) {
    let list: TaskItem[];
    if (Array.isArray(ov.fullTasks)) {
      list = ov.fullTasks.map((t) => overrideTaskToItem(t, "自訂"));
    } else {
      const hidden = new Set(ov.hiddenTaskIds ?? []);
      list = defaultTasks
        .filter((t) => !hidden.has(t.id))
        .map((t) => {
          const edit = ov.taskEdits?.[t.id];
          if (!edit) return t;
          return {
            ...t,
            title: edit.title?.trim() ? edit.title : t.title,
            steps: typeof edit.detail === "string" ? edit.detail : t.steps,
          };
        });
      for (const added of ov.addedTasks ?? []) {
        if (!list.some((t) => t.id === added.id)) {
          list.push(overrideTaskToItem(added, "加選"));
        }
      }
    }
    tasks = list;
  }

  let reminderText = base.reminderText;
  if (isRest) {
    reminderText = ov.restLabel?.trim() ? `${ov.restLabel.trim()}日略過` : defaultRest ? "旅遊日略過" : "休息日略過";
  } else if (ov.reminderTime && ov.reminderTime.trim()) {
    reminderText = formatReminder(ov.reminderTime);
  } else if (defaultRest) {
    reminderText = "16:30 提醒";
  }

  const plan: DayPlan = {
    ...base,
    reminderText,
    tasks,
    defaultTasks,
  };
  delete plan.travelNote;
  delete plan.restLabel;
  if (isRest) {
    plan.travelNote =
      ov.restNote?.trim() ||
      (defaultRest && typeof ov.isRestDay !== "boolean"
        ? base.travelNote
        : "休息日，今天不排家事，好好放鬆。");
    const label = ov.restLabel?.trim();
    plan.restLabel = label === "旅" || label === "休" ? label : defaultRest ? "旅" : "休";
  }
  return plan;
}

export function isRestDayResolved(
  dateKey: string,
  schedule: ScheduleOverrides | null | undefined,
): boolean {
  const ov = schedule?.days?.[dateKey];
  if (ov && typeof ov.isRestDay === "boolean") return ov.isRestDay;
  return isTravelDate(dateKey);
}

export function restLabelFor(
  dateKey: string,
  schedule: ScheduleOverrides | null | undefined,
): "旅" | "休" {
  return resolveDayPlan(dateKey, schedule)?.restLabel ?? "休";
}

export function isKnownTaskResolved(
  dateKey: string,
  taskId: string,
  schedule: ScheduleOverrides | null | undefined,
): boolean {
  const plan = resolveDayPlan(dateKey, schedule);
  if (!plan) return false;
  if (plan.tasks.some((t) => t.id === taskId)) return true;
  // Allow toggling a default task that is currently hidden (harmless, keeps data).
  return Boolean(plan.defaultTasks?.some((t) => t.id === taskId));
}

function summarize(tasks: TaskItem[]): string {
  const extras = tasks
    .filter((t) => !["cats", "dishes", "laundry-trash"].includes(t.id))
    .map((t) => t.title);
  if (tasks.length === 0) return "無安排";
  if (extras.length === 0) return "每日";
  return `每日＋${extras.join("、")}`;
}

const DECEMBER_ROWS: Array<{ id: string; date: string; end?: string }> = [
  { id: "2026-12-22", date: "12/22（二）" },
  { id: "2026-12-23", date: "12/23（三）" },
  { id: "2026-12-24", date: "12/24（四）" },
  { id: "2026-12-25", date: "12/25–12/27", end: "2026-12-27" },
  { id: "2026-12-28", date: "12/28（一）" },
  { id: "2026-12-29", date: "12/29（二）" },
  { id: "2026-12-30", date: "12/30（三）" },
  { id: "2026-12-31", date: "12/31（四）" },
];

function rowFor(dateKey: string, schedule: ScheduleOverrides | null | undefined): ScheduleRow {
  const plan = resolveDayPlan(dateKey, schedule)!;
  const wd = WEEKDAY_LABELS[weekdayIndex(dateKey)].replace("週", "");
  const date = `${formatShortDate(dateKey)}（${wd}）`;
  if (plan.travelNote) {
    return {
      id: dateKey,
      date,
      time: "略過",
      summary: plan.restLabel === "旅" ? "旅遊日" : "休息日",
      muted: true,
    };
  }
  return {
    id: dateKey,
    date,
    time: reminderTimeOf(plan) || "—",
    summary: summarize(plan.tasks).replace("全室吸地板", "吸地板"),
  };
}

/** Schedule rows for a month. For December 2026 keeps the original 「12 月後續安排」 list. */
export function monthScheduleRows(
  year: number,
  month: number,
  todayKey: string,
  schedule: ScheduleOverrides | null | undefined,
): ScheduleRow[] {
  const prefix = `${year}-${String(month).padStart(2, "0")}-`;
  if (year === 2026 && month === 12) {
    const rows: ScheduleRow[] = [];
    for (const row of DECEMBER_ROWS) {
      const end = row.end ?? row.id;
      if (end < todayKey && end < "2026-12-31") {
        // keep rows from today onward, like the original list
        continue;
      }
      if (row.end) {
        const plan = resolveDayPlan(row.id, schedule)!;
        const stillDefaultTravel = ["2026-12-25", "2026-12-26", "2026-12-27"].every(
          (k) => isRestDayResolved(k, schedule) && resolveDayPlan(k, schedule)?.restLabel === "旅",
        );
        if (stillDefaultTravel) {
          rows.push({ id: row.id, date: row.date, time: "略過", summary: "小琉球旅遊", muted: true });
          continue;
        }
        for (const k of eachDateKey(row.id, row.end)) {
          if (k >= todayKey || k >= "2026-12-31") rows.push(rowFor(k, schedule));
        }
        void plan;
        continue;
      }
      const r = rowFor(row.id, schedule);
      rows.push({ ...r, date: row.date });
    }
    return rows;
  }

  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const start = `${prefix}01`;
  const end = `${prefix}${String(last).padStart(2, "0")}`;
  const from = todayKey > start && todayKey <= end ? todayKey : start;
  if (todayKey > end) return [];
  return eachDateKey(from, end).map((k) => rowFor(k, schedule));
}

export function monthTitle(year: number, month: number): string {
  return `${year} 年 ${month} 月`;
}

export function nextDateKey(dateKey: string): string {
  return addDays(dateKey, 1);
}

export function monthOf(dateKey: string): { year: number; month: number } {
  const { year, month } = parseDateKey(dateKey);
  return { year, month };
}
