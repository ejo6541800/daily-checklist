import {
  LAST_PLANNED_DATE_KEY,
  START_DATE_KEY,
  TRAVEL_DATES,
  WEEKDAY_LABELS,
  addDays,
  diffDays,
  eachDateKey,
  formatDateText,
  formatShortDate,
  isDateKey,
  maxDateKey,
  weekdayIndex,
} from "./dates";
import type { DayPlan, ScheduleRow, TaskItem } from "./types";

export const DAILY_TASKS: TaskItem[] = [
  {
    id: "cats",
    tag: "每天",
    title: "貓咪照護",
    steps: "鏟貓砂・洗水碗換新水・補飼料",
  },
  {
    id: "dishes",
    tag: "每天",
    title: "整理桌面",
    steps: "收飲料杯和垃圾・洗當天碗盤晾乾・擦桌面",
  },
  {
    id: "laundry-trash",
    tag: "每天",
    title: "垃圾",
    steps: "廚餘和滿的垃圾袋綁好拿去丟",
  },
];

export const VACUUM_TASK: TaskItem = {
  id: "vacuum",
  tag: "每 2 天",
  title: "全室吸地板",
  steps: "重點吸貓砂盆周圍落砂・沙發與床底・牆角貓毛",
};

const WASH_CLOTHES_TASK: TaskItem = {
  id: "wash-clothes",
  tag: "每週",
  title: "洗衣服",
  steps: "髒衣整理分類洗・晾乾・收折歸位",
};

const MOP_TASK: TaskItem = {
  id: "mop",
  tag: "每週",
  title: "全室拖地",
  steps: "先吸完地・再用清水或寵物安全清潔劑拖全室",
};

const BATHROOM_TASK: TaskItem = {
  id: "bathroom",
  tag: "每 2 週",
  title: "刷浴室",
  steps: "清排水孔毛髮・刷馬桶內壁與坐墊・洗洗手台鏡子・沖瓶底水垢",
};

const BEDDING_TASK: TaskItem = {
  id: "bedding",
  tag: "每月",
  title: "換寢具",
  steps: "拆床單被套枕套去洗・換上乾淨的・雜物歸位",
};

export const LITTER_BOX_DEEP_TASK: TaskItem = {
  id: "litter-box-deep",
  tag: "每月",
  title: "貓砂盆大洗",
  steps: "倒掉舊砂・溫水加中性清潔劑刷洗盆與砂鏟・擦乾換新砂",
};

export const FRIDGE_CLEAN_TASK: TaskItem = {
  id: "fridge-clean",
  tag: "每月",
  title: "冰箱整理",
  steps: "丟過期食物・濕布擦層板",
};

export const FILTERS_APPLIANCES_TASK: TaskItem = {
  id: "filters-appliances",
  tag: "每月",
  title: "濾網與家電",
  steps: "洗冷氣和清淨機濾網晾乾・清吸塵器集塵盒和刷頭毛髮",
};

export const RESTOCK_TASK: TaskItem = {
  id: "restock",
  tag: "每月",
  title: "日常補貨",
  steps: "衛生紙・洗衣精・柔軟精・濕紙巾・垃圾袋・貓砂・飼料",
};

/** Reminder time per date from the official monthly work schedule (only the time is ever shown). */
const SCHEDULED_REMINDERS: Record<string, string> = {
  // January 2027: 13:00 on 1/1 and on the weekend / on-call days; 16:30 on weekday day shifts.
  "2027-01-01": "13:00 提醒",
  "2027-01-02": "13:00 提醒",
  "2027-01-03": "13:00 提醒",
  "2027-01-04": "16:30 提醒",
  "2027-01-05": "16:30 提醒",
  "2027-01-06": "16:30 提醒",
  "2027-01-07": "16:30 提醒",
  "2027-01-08": "16:30 提醒",
  "2027-01-09": "13:00 提醒",
  "2027-01-10": "13:00 提醒",
  "2027-01-11": "16:30 提醒",
  "2027-01-12": "16:30 提醒",
  "2027-01-13": "16:30 提醒",
  "2027-01-14": "16:30 提醒",
  "2027-01-15": "16:30 提醒",
  "2027-01-16": "13:00 提醒",
  "2027-01-17": "13:00 提醒",
  "2027-01-18": "16:30 提醒",
  "2027-01-19": "16:30 提醒",
  "2027-01-20": "16:30 提醒",
  "2027-01-21": "16:30 提醒",
  "2027-01-22": "16:30 提醒",
  "2027-01-23": "13:00 提醒",
  "2027-01-24": "13:00 提醒",
  "2027-01-25": "16:30 提醒",
  "2027-01-26": "16:30 提醒",
  "2027-01-27": "16:30 提醒",
  "2027-01-28": "16:30 提醒",
  "2027-01-29": "16:30 提醒",
  "2027-01-30": "13:00 提醒",
  "2027-01-31": "13:00 提醒",
};

/** Monthly big-clean chores placed on specific dates. */
const MONTHLY_ASSIGNMENTS: Record<string, TaskItem[]> = {
  "2027-01-09": [LITTER_BOX_DEEP_TASK, FRIDGE_CLEAN_TASK],
  "2027-01-10": [FILTERS_APPLIANCES_TASK, RESTOCK_TASK],
};

const PLANNED_DAYS: DayPlan[] = [
  plannedDay("2026-12-17", "20:30 提醒", [...DAILY_TASKS, VACUUM_TASK]),
  plannedDay("2026-12-18", "20:30 提醒", [...DAILY_TASKS]),
  plannedDay("2026-12-19", "13:00 提醒", [
    ...DAILY_TASKS,
    VACUUM_TASK,
    WASH_CLOTHES_TASK,
    MOP_TASK,
  ]),
  plannedDay("2026-12-20", "13:00 提醒", [...DAILY_TASKS, BATHROOM_TASK, BEDDING_TASK]),
  plannedDay("2026-12-21", "16:30 提醒", [...DAILY_TASKS, VACUUM_TASK]),
  plannedDay("2026-12-22", "16:30 提醒", [...DAILY_TASKS]),
  plannedDay("2026-12-23", "16:30 提醒", [...DAILY_TASKS, VACUUM_TASK]),
  plannedDay("2026-12-24", "16:30 提醒", [...DAILY_TASKS]),
  travelDay("2026-12-25"),
  travelDay("2026-12-26"),
  travelDay("2026-12-27"),
  plannedDay("2026-12-28", "隔日 00:30 提醒", [...DAILY_TASKS]),
  plannedDay("2026-12-29", "隔日 00:30 提醒", [...DAILY_TASKS, VACUUM_TASK]),
  plannedDay("2026-12-30", "隔日 00:30 提醒", [...DAILY_TASKS]),
  plannedDay("2026-12-31", "隔日 00:30 提醒", [...DAILY_TASKS, VACUUM_TASK]),
];

const PLANNED_BY_DATE = new Map(PLANNED_DAYS.map((plan) => [plan.id, plan]));

export const DECEMBER_SCHEDULE: ScheduleRow[] = [
  { id: "2026-12-22", date: "12/22（二）", time: "16:30", summary: "每日" },
  { id: "2026-12-23", date: "12/23（三）", time: "16:30", summary: "每日＋吸地板" },
  { id: "2026-12-24", date: "12/24（四）", time: "16:30", summary: "每日" },
  { id: "2026-12-25", date: "12/25–12/27", time: "略過", summary: "小琉球旅遊", muted: true },
  { id: "2026-12-28", date: "12/28（一）", time: "隔日 00:30", summary: "每日" },
  { id: "2026-12-29", date: "12/29（二）", time: "隔日 00:30", summary: "每日＋吸地板" },
  { id: "2026-12-30", date: "12/30（三）", time: "隔日 00:30", summary: "每日" },
  { id: "2026-12-31", date: "12/31（四）", time: "隔日 00:30", summary: "每日＋吸地板" },
];

export const MONTHLY_ITEMS: Array<{ title: string; steps: string }> = [
  { title: "貓砂盆大洗", steps: "倒掉舊砂・溫水加中性清潔劑刷洗盆與砂鏟・擦乾換新砂" },
  { title: "冰箱整理", steps: "丟過期食物・濕布擦層板" },
  { title: "濾網與家電", steps: "洗冷氣和清淨機濾網晾乾・清吸塵器集塵盒和刷頭毛髮" },
  { title: "日常補貨", steps: "衛生紙・洗衣精・柔軟精・濕紙巾・垃圾袋・貓砂・飼料" },
];

function plannedDay(id: string, reminderText: string, tasks: TaskItem[]): DayPlan {
  return {
    id,
    shortDate: formatShortDate(id),
    weekday: WEEKDAY_LABELS[weekdayIndex(id)],
    dateText: formatDateText(id),
    reminderText,
    tasks,
  };
}

function travelDay(id: string): DayPlan {
  return {
    id,
    shortDate: formatShortDate(id),
    weekday: WEEKDAY_LABELS[weekdayIndex(id)],
    dateText: formatDateText(id),
    reminderText: "旅遊日略過",
    travelNote: "小琉球旅遊日，今天不排家事，好好放鬆。",
    tasks: [],
  };
}

export function isTravelDate(dateKey: string): boolean {
  return TRAVEL_DATES.has(dateKey);
}

export function isVacuumDay(dateKey: string): boolean {
  return diffDays(START_DATE_KEY, dateKey) % 2 === 0;
}

export function generateDayPlan(dateKey: string, ignoreTravel = false): DayPlan {
  if (!ignoreTravel && isTravelDate(dateKey)) return travelDay(dateKey);

  const tasks: TaskItem[] = [...DAILY_TASKS];
  if (isVacuumDay(dateKey)) tasks.push(VACUUM_TASK);

  const weekday = weekdayIndex(dateKey);
  if (weekday === 6) {
    tasks.push(WASH_CLOTHES_TASK, MOP_TASK);
  }
  if (dateKey >= "2027-01-01") {
    // From January 2027: bathroom every 2 weeks (1/3, 1/17, 1/31...), bedding once a month (1/24, 2/21...).
    if (diffDays("2027-01-03", dateKey) % 14 === 0) tasks.push(BATHROOM_TASK);
    if (diffDays("2027-01-24", dateKey) % 28 === 0) tasks.push(BEDDING_TASK);
  } else if (weekday === 0) {
    tasks.push(BATHROOM_TASK);
    if (diffDays("2026-12-20", dateKey) % 14 === 0) {
      tasks.push(BEDDING_TASK);
    }
  }

  for (const monthly of MONTHLY_ASSIGNMENTS[dateKey] ?? []) {
    if (!tasks.some((t) => t.id === monthly.id)) tasks.push(monthly);
  }

  return {
    id: dateKey,
    shortDate: formatShortDate(dateKey),
    weekday: WEEKDAY_LABELS[weekday],
    dateText: formatDateText(dateKey),
    reminderText: SCHEDULED_REMINDERS[dateKey] ?? "16:30 提醒",
    tasks,
  };
}

export function getDayPlan(dateKey: string): DayPlan | null {
  if (!isDateKey(dateKey)) return null;
  const planned = PLANNED_BY_DATE.get(dateKey);
  if (planned) return planned;
  if (dateKey < START_DATE_KEY) {
    return {
      id: dateKey,
      shortDate: formatShortDate(dateKey),
      weekday: WEEKDAY_LABELS[weekdayIndex(dateKey)],
      dateText: formatDateText(dateKey),
      reminderText: "尚未開始排程",
      tasks: [],
    };
  }
  return generateDayPlan(dateKey);
}

export function requireDayPlan(dateKey: string): DayPlan {
  const plan = getDayPlan(dateKey);
  if (!plan) {
    throw new Error(`Invalid date: ${dateKey}`);
  }
  return plan;
}

export function dateBarRange(todayKey: string, selectedKey: string): string[] {
  const end = maxDateKey(
    LAST_PLANNED_DATE_KEY,
    maxDateKey(addDays(todayKey, 14), selectedKey),
  );
  const start = START_DATE_KEY;
  if (selectedKey < start) {
    return eachDateKey(selectedKey, end);
  }
  return eachDateKey(start, end);
}

export function upcomingSchedule(todayKey: string): ScheduleRow[] {
  if (todayKey <= LAST_PLANNED_DATE_KEY) {
    return DECEMBER_SCHEDULE.filter((row) => {
      if (row.id === "2026-12-25") return todayKey <= "2026-12-27";
      return row.id >= todayKey;
    });
  }

  const rows: ScheduleRow[] = [];
  const end = addDays(todayKey, 10);
  for (const dateKey of eachDateKey(todayKey, end)) {
    const plan = requireDayPlan(dateKey);
    if (plan.travelNote) {
      rows.push({
        id: dateKey,
        date: `${formatShortDate(dateKey)}（${plan.weekday.replace("週", "")}）`,
        time: "略過",
        summary: "旅遊日",
        muted: true,
      });
      continue;
    }
    rows.push({
      id: dateKey,
      date: `${formatShortDate(dateKey)}（${plan.weekday.replace("週", "")}）`,
      time: plan.reminderText.replace(" 提醒", ""),
      summary: summarizeTasks(plan.tasks),
    });
  }
  return rows;
}

export function summarizeTasks(tasks: TaskItem[]): string {
  const extras = tasks
    .filter((task) => !DAILY_TASKS.some((daily) => daily.id === task.id))
    .map((task) => task.title);
  if (extras.length === 0) return "每日";
  return `每日＋${extras.join("、")}`;
}

export function isKnownTask(dateKey: string, taskId: string): boolean {
  const plan = getDayPlan(dateKey);
  return Boolean(plan?.tasks.some((task) => task.id === taskId));
}
