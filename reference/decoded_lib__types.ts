export interface TaskItem {
  id: string;
  tag: string;
  title: string;
  steps: string;
}

export interface DayPlan {
  id: string;
  shortDate: string;
  weekday: string;
  dateText: string;
  reminderText: string;
  travelNote?: string;
  tasks: TaskItem[];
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
