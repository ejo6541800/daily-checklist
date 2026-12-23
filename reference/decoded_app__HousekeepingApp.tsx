"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  WEEKDAY_HEADERS,
  dateBarLabel,
  daysInMonth,
  formatDateText,
  parseDateKey,
  shiftMonth,
  taipeiToday,
  toDateKey,
  weekdayIndex,
} from "@/lib/dates";
import {
  MONTHLY_ITEMS,
  dateBarRange,
  getDayPlan,
  isTravelDate,
  upcomingSchedule,
} from "@/lib/plans";
import {
  completedDaysInMonth,
  completedTaskCount,
  computeStreakDays,
  isDayComplete,
} from "@/lib/streak";
import type { AppState, CheckMap } from "@/lib/types";

const RING_RADIUS = 28;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function cloneChecks(checks: CheckMap): CheckMap {
  const next: CheckMap = {};
  for (const [date, tasks] of Object.entries(checks)) {
    next[date] = { ...tasks };
  }
  return next;
}

export default function HousekeepingApp({
  initialChecks,
}: {
  initialChecks: CheckMap;
}) {
  const todayKey = taipeiToday();
  const [selectedKey, setSelectedKey] = useState(todayKey);
  const [checks, setChecks] = useState<CheckMap>(initialChecks);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveHint, setSaveHint] = useState("");
  const [openSection, setOpenSection] = useState<string | null>(null);
  const selectedMonth = parseDateKey(selectedKey);
  const [calendarYear, setCalendarYear] = useState(selectedMonth.year);
  const [calendarMonth, setCalendarMonth] = useState(selectedMonth.month);
  const todayTabRef = useRef<HTMLButtonElement>(null);
  const dateBarRef = useRef<HTMLDivElement>(null);
  const saveTimer = useRef<number | null>(null);
  const checksRef = useRef<CheckMap>(initialChecks);

  const plan = getDayPlan(selectedKey);
  const dateKeys = useMemo(
    () => dateBarRange(todayKey, selectedKey),
    [todayKey, selectedKey],
  );
  const doneCount = completedTaskCount(selectedKey, checks);
  const totalCount = plan?.tasks.length ?? 0;
  const dayComplete = isDayComplete(selectedKey, checks);
  const streakDays = computeStreakDays(todayKey, checks);
  const travel = Boolean(plan?.travelNote);
  const scheduleRows = upcomingSchedule(todayKey);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/state")
      .then(async (response) => {
        if (!response.ok) throw new Error("load failed");
        return (await response.json()) as AppState;
      })
      .then((state) => {
        if (!cancelled) {
          const loaded = state.checks ?? {};
          checksRef.current = loaded;
          setChecks(loaded);
          setError(null);
        }
      })
      .catch(() => {
        if (!cancelled) setError("讀取打卡紀錄失敗，請重新整理。");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    setLoading(false);
    return () => {
      cancelled = true;
    };
  }, []);

  function centerDateTab(dateKey: string, behavior: ScrollBehavior = "smooth") {
    const bar = dateBarRef.current;
    const tab = bar?.querySelector<HTMLElement>(`[data-date="${dateKey}"]`);
    if (!bar || !tab) return;
    const barRect = bar.getBoundingClientRect();
    const tabRect = tab.getBoundingClientRect();
    const delta =
      tabRect.left + tabRect.width / 2 - (barRect.left + barRect.width / 2);
    bar.scrollTo({ left: Math.max(0, bar.scrollLeft + delta), behavior });
  }

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      centerDateTab(todayKey, "auto");
    });
    return () => window.cancelAnimationFrame(frame);
  }, [todayKey, dateKeys.length]);

  useEffect(() => {
    const month = parseDateKey(selectedKey);
    setCalendarYear(month.year);
    setCalendarMonth(month.month);
  }, [selectedKey]);

  function flashSaved() {
    setSaveHint("已自動儲存");
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => setSaveHint(""), 1600);
  }

  async function persist(nextChecks: CheckMap, request: Promise<Response>) {
    const previous = checksRef.current;
    checksRef.current = nextChecks;
    setChecks(nextChecks);
    try {
      const response = await request;
      if (!response.ok) throw new Error("save failed");
      const state = (await response.json()) as AppState;
      const saved = state.checks ?? nextChecks;
      checksRef.current = saved;
      setChecks(saved);
      setError(null);
      flashSaved();
    } catch {
      checksRef.current = previous;
      setChecks(previous);
      setError("儲存失敗，已還原剛才的勾選。");
    }
  }

  function toggleTask(taskId: string) {
    if (!plan || travel) return;
    const next = cloneChecks(checksRef.current);
    const current = Boolean(next[selectedKey]?.[taskId]);
    next[selectedKey] = { ...(next[selectedKey] ?? {}), [taskId]: !current };
    void persist(
      next,
      fetch("/api/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: selectedKey,
          taskId,
          checked: !current,
        }),
      }),
    );
  }

  function toggleDay() {
    if (!plan || travel || plan.tasks.length === 0) return;
    const markDone = !isDayComplete(selectedKey, checksRef.current);
    const next = cloneChecks(checksRef.current);
    next[selectedKey] = {};
    for (const task of plan.tasks) {
      next[selectedKey][task.id] = markDone;
    }
    void persist(
      next,
      fetch("/api/day", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: selectedKey, checked: markDone }),
      }),
    );
  }

  function jumpToDate(dateKey: string, showChecklist = false) {
    setSelectedKey(dateKey);
    window.requestAnimationFrame(() => {
      centerDateTab(dateKey);
      if (showChecklist) {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });
  }

  const progress = totalCount === 0 ? 0 : doneCount / totalCount;
  const ringOffset = RING_CIRCUMFERENCE * (1 - progress);
  const streakLabel = dayComplete ? "這天全部完成" : `連續打卡 ${streakDays} 天`;

  return (
    <main className="app-shell">
      <h1 className="page-title">家事打卡清單</h1>

      {loading ? <p className="loading">載入打卡紀錄中…</p> : null}
      {error ? <p className="error-banner">{error}</p> : null}

      <section className="card status-card">
        <div>
          <div className="status-date">{plan?.dateText ?? formatDateText(selectedKey)}</div>
          <div className="status-reminder">{plan?.reminderText ?? ""}</div>
          <div className="streak-pill">{streakLabel}</div>
        </div>
        {!travel && totalCount > 0 ? (
          <div className="progress-ring" aria-label={`完成 ${doneCount}/${totalCount}`}>
            <svg viewBox="0 0 72 72" aria-hidden="true">
              <circle className="track" cx="36" cy="36" r={RING_RADIUS} />
              <circle
                className="fill"
                cx="36"
                cy="36"
                r={RING_RADIUS}
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={ringOffset}
              />
            </svg>
            <div className="progress-label">
              {doneCount}/{totalCount}
            </div>
          </div>
        ) : null}
      </section>

      <div className="date-bar" ref={dateBarRef}>
        <div className="date-bar-inner">
          {dateKeys.map((dateKey) => (
            <button
              key={dateKey}
              type="button"
              data-date={dateKey}
              ref={dateKey === todayKey ? todayTabRef : undefined}
              className={`date-tab${dateKey === selectedKey ? " active" : ""}`}
              onClick={() => jumpToDate(dateKey)}
            >
              {dateBarLabel(dateKey, todayKey)}
            </button>
          ))}
        </div>
      </div>

      {travel ? (
        <section className="card travel-card">{plan?.travelNote}</section>
      ) : plan && plan.tasks.length > 0 ? (
        <>
          <section className="card task-card">
            {plan.tasks.map((task) => {
              const checked = Boolean(checks[selectedKey]?.[task.id]);
              return (
                <button
                  key={task.id}
                  type="button"
                  className={`task-row${checked ? " checked" : ""}`}
                  onClick={() => toggleTask(task.id)}
                  aria-pressed={checked}
                >
                  <span className="check-circle" aria-hidden="true">
                    <svg viewBox="0 0 16 16">
                      <path
                        d="M3.5 8.2 6.4 11l6.1-6.4"
                        fill="none"
                        stroke="var(--check-mark)"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  <span className="task-copy">
                    <span className="task-title-row">
                      <span className="task-title">{task.title}</span>
                      <span className="task-tag">{task.tag}</span>
                    </span>
                    <span className="task-steps">{task.steps}</span>
                  </span>
                </button>
              );
            })}
          </section>
          <button type="button" className="primary-button" onClick={toggleDay}>
            {dayComplete ? "重設這天勾選" : "全部標記完成"}
          </button>
        </>
      ) : (
        <section className="card travel-card">這天還沒有家事安排。</section>
      )}

      <p className="save-hint" aria-live="polite">
        {saveHint}
      </p>

      <div className="section-list">
        <CollapsibleSection
          id="records"
          title="當月打卡紀錄"
          open={openSection === "records"}
          onToggle={() =>
            setOpenSection((current) => (current === "records" ? null : "records"))
          }
        >
          <MonthCalendar
            year={calendarYear}
            month={calendarMonth}
            todayKey={todayKey}
            selectedKey={selectedKey}
            checks={checks}
            streakDays={streakDays}
            onPrev={() => {
              const next = shiftMonth(calendarYear, calendarMonth, -1);
              setCalendarYear(next.year);
              setCalendarMonth(next.month);
            }}
            onNext={() => {
              const next = shiftMonth(calendarYear, calendarMonth, 1);
              setCalendarYear(next.year);
              setCalendarMonth(next.month);
            }}
            onSelect={(dateKey) => jumpToDate(dateKey, true)}
          />
        </CollapsibleSection>

        <CollapsibleSection
          id="schedule"
          title={todayKey <= "2026-12-31" ? "12 月後續安排" : "後續安排"}
          open={openSection === "schedule"}
          onToggle={() =>
            setOpenSection((current) => (current === "schedule" ? null : "schedule"))
          }
        >
          {scheduleRows.map((row) => (
            <div key={row.id} className={`schedule-row${row.muted ? " muted" : ""}`}>
              <span>{row.date}</span>
              <span>{row.time}</span>
              <span>{row.summary}</span>
            </div>
          ))}
        </CollapsibleSection>

        <CollapsibleSection
          id="monthly"
          title="月初 1–10 號休假大項"
          open={openSection === "monthly"}
          onToggle={() =>
            setOpenSection((current) => (current === "monthly" ? null : "monthly"))
          }
        >
          {MONTHLY_ITEMS.map((item) => (
            <div key={item.title} className="monthly-item">
              <strong>{item.title}</strong>
              <p>{item.steps}</p>
            </div>
          ))}
        </CollapsibleSection>
      </div>
    </main>
  );
}

function CollapsibleSection({
  id,
  title,
  open,
  onToggle,
  children,
}: {
  id: string;
  title: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="card section">
      <button
        type="button"
        className="section-toggle"
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        onClick={onToggle}
      >
        <span>{title}</span>
        <span>{open ? "收合" : "展開"}</span>
      </button>
      {open ? (
        <div className="section-body" id={`${id}-panel`}>
          {children}
        </div>
      ) : null}
    </section>
  );
}

function MonthCalendar({
  year,
  month,
  todayKey,
  selectedKey,
  checks,
  streakDays,
  onPrev,
  onNext,
  onSelect,
}: {
  year: number;
  month: number;
  todayKey: string;
  selectedKey: string;
  checks: CheckMap;
  streakDays: number;
  onPrev: () => void;
  onNext: () => void;
  onSelect: (dateKey: string) => void;
}) {
  const firstWeekday = weekdayIndex(toDateKey(year, month, 1));
  const totalDays = daysInMonth(year, month);
  const completed = completedDaysInMonth(year, month, checks);
  const cells: Array<string | null> = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: totalDays }, (_, index) => toDateKey(year, month, index + 1)),
  ];

  return (
    <div>
      <div className="month-nav">
        <button type="button" onClick={onPrev} aria-label="上一個月">
          ‹
        </button>
        <div className="month-title">
          {year} 年 {month} 月
        </div>
        <button type="button" onClick={onNext} aria-label="下一個月">
          ›
        </button>
      </div>
      <div className="calendar-weekdays">
        {WEEKDAY_HEADERS.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
      <div className="calendar-grid" style={{ marginTop: 8 }}>
        {cells.map((dateKey, index) => {
          if (!dateKey) {
            return <div key={`empty-${index}`} className="calendar-cell empty" />;
          }
          const travel = isTravelDate(dateKey);
          const done = isDayComplete(dateKey, checks);
          const className = [
            "calendar-cell",
            dateKey === todayKey ? "today" : "",
            dateKey === selectedKey ? "selected" : "",
            done ? "done" : "",
            travel ? "travel" : "",
          ]
            .filter(Boolean)
            .join(" ");
          return (
            <button
              key={dateKey}
              type="button"
              className={className}
              onClick={() => onSelect(dateKey)}
            >
              {travel ? "旅" : parseDateKey(dateKey).day}
            </button>
          );
        })}
      </div>
      <div className="calendar-meta">
        <span>完成 {completed.length} 天</span>
        <span>連續打卡 {streakDays} 天</span>
      </div>
    </div>
  );
}
