import { START_DATE_KEY, addDays, daysInMonth, formatShortDate, parseDateKey, toDateKey } from "./dates";
import { DAILY_TASKS } from "./plans";
import { isRestDayResolved, resolveDayPlan } from "./schedule";
import type { ScheduleOverrides } from "./types";

export type PlanIconKey =
  | "vacuum"
  | "wash-clothes"
  | "mop"
  | "bathroom"
  | "bedding"
  | "litter-box-deep"
  | "fridge-clean"
  | "filters-appliances"
  | "restock"
  | "custom"
  | "travel"
  | "rest";

export interface PlanGridCell {
  dateKey: string;
  day: number;
  /** before the plan started (no chores scheduled) */
  beforeStart: boolean;
  rest: boolean;
  restKind: "travel" | "rest" | null;
  icons: PlanIconKey[];
  label: string;
}

const DAILY_IDS = new Set(DAILY_TASKS.map((t) => t.id));
const KNOWN_EXTRAS: PlanIconKey[] = [
  "vacuum",
  "wash-clothes",
  "mop",
  "bathroom",
  "bedding",
  "litter-box-deep",
  "fridge-clean",
  "filters-appliances",
  "restock",
];

const ICON_LABELS: Record<PlanIconKey, string> = {
  vacuum: "吸地板",
  "wash-clothes": "洗衣",
  mop: "拖地",
  bathroom: "浴室",
  bedding: "寢具",
  "litter-box-deep": "貓砂盆大洗",
  "fridge-clean": "冰箱整理",
  "filters-appliances": "濾網與家電",
  restock: "日常補貨",
  custom: "加的小事",
  travel: "旅遊",
  rest: "放假",
};

export function planIconLabel(key: PlanIconKey): string {
  return ICON_LABELS[key];
}

export function planGridCell(
  dateKey: string,
  schedule: ScheduleOverrides | null | undefined,
): PlanGridCell {
  const day = parseDateKey(dateKey).day;
  const plan = resolveDayPlan(dateKey, schedule);
  if (dateKey < START_DATE_KEY && !schedule?.days?.[dateKey]) {
    return { dateKey, day, beforeStart: true, rest: false, restKind: null, icons: [], label: "" };
  }
  if (isRestDayResolved(dateKey, schedule)) {
    const kind = plan?.restLabel === "旅" ? "travel" : "rest";
    return {
      dateKey,
      day,
      beforeStart: false,
      rest: true,
      restKind: kind,
      icons: kind === "travel" ? ["travel"] : [],
      label: kind === "travel" ? "旅遊" : "放假",
    };
  }
  const extras = (plan?.tasks ?? []).filter((t) => !DAILY_IDS.has(t.id));
  const icons: PlanIconKey[] = [];
  for (const key of KNOWN_EXTRAS) {
    if (extras.some((t) => t.id === key)) icons.push(key);
  }
  if (extras.some((t) => !(KNOWN_EXTRAS as string[]).includes(t.id))) icons.push("custom");
  return {
    dateKey,
    day,
    beforeStart: false,
    rest: false,
    restKind: null,
    icons,
    label: icons.map(planIconLabel).join("、"),
  };
}

export function monthGridCells(
  year: number,
  month: number,
  schedule: ScheduleOverrides | null | undefined,
): Array<PlanGridCell | null> {
  const first = toDateKey(year, month, 1);
  const lead = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const cells: Array<PlanGridCell | null> = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= daysInMonth(year, month); d++) {
    cells.push(planGridCell(toDateKey(year, month, d), schedule));
  }
  void first;
  return cells;
}

function restName(dateKey: string, schedule: ScheduleOverrides | null | undefined): string {
  const plan = resolveDayPlan(dateKey, schedule);
  const note = (plan?.travelNote ?? "").trim();
  if (note.includes("小琉球")) return "小琉球旅遊";
  if (!note || note === "休息日，今天不排家事，好好放鬆。") {
    return plan?.restLabel === "旅" ? "旅遊" : "放假";
  }
  return note.replace(/[。！!\s]+$/, "");
}

/** Consecutive rest/travel periods overlapping the month, e.g. "12/25–12/27 小琉球旅遊". */
export function monthRestPeriods(
  year: number,
  month: number,
  schedule: ScheduleOverrides | null | undefined,
): string[] {
  const start = toDateKey(year, month, 1);
  const end = toDateKey(year, month, daysInMonth(year, month));
  const out: string[] = [];
  let k = start;
  while (k <= end) {
    const cell = planGridCell(k, schedule);
    if (!cell.rest) {
      k = addDays(k, 1);
      continue;
    }
    const name = restName(k, schedule);
    let from = k;
    let to = k;
    // extend backwards/forwards across month edges
    while (planGridCell(addDays(from, -1), schedule).rest && restName(addDays(from, -1), schedule) === name) {
      from = addDays(from, -1);
    }
    let next = addDays(to, 1);
    while (planGridCell(next, schedule).rest && restName(next, schedule) === name) {
      to = next;
      next = addDays(next, 1);
    }
    out.push(
      from === to
        ? `${formatShortDate(from)} ${name}`
        : `${formatShortDate(from)}–${formatShortDate(to)} ${name}`,
    );
    k = addDays(to, 1);
  }
  return out;
}
