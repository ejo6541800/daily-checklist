export interface TaskItem {
  id: string;
  tag: string;
  title: string;
  steps: string;
  custom?: boolean;
}

export interface DayPlan {
  id: string;
  shortDate: string;
  weekday: string;
  dateText: string;
  reminderText: string;
  travelNote?: string;
  restLabel?: "旅" | "休";
  tasks: TaskItem[];
  /** Default tasks for this day before overrides (used by the editor). */
  defaultTasks?: TaskItem[];
}

export interface ScheduleRow {
  id: string;
  date: string;
  time: string;
  summary: string;
  muted?: boolean;
}

export type CheckMap = Record<string, Record<string, boolean>>;

export interface AppState {
  checks: CheckMap;
  updatedAt: string | null;
}

export interface OverrideTask {
  id: string;
  title: string;
  detail?: string;
  badge?: string;
}

export interface DayOverride {
  reminderTime?: string;
  isRestDay?: boolean;
  restLabel?: string;
  restNote?: string;
  addedTasks?: OverrideTask[];
  hiddenTaskIds?: string[];
  taskEdits?: Record<string, { title?: string; detail?: string }>;
  fullTasks?: OverrideTask[];
}

export interface ScheduleOverrides {
  days: Record<string, DayOverride>;
  updatedAt?: string | null;
}

export interface StateResponse extends AppState {
  schedule: ScheduleOverrides;
  pinEnabled: boolean;
}
