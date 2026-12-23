import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  WEEKDAY_HEADERS,
  addDays,
  dateBarLabel,
  daysInMonth,
  eachDateKey,
  formatDateText,
  parseDateKey,
  shiftMonth,
  taipeiToday,
  toDateKey,
  weekdayIndex,
} from "./lib/dates";
import {
  monthGridCells,
  monthRestPeriods,
  type PlanIconKey,
} from "./lib/planGrid";
import {
  isRestDayResolved,
  reminderTimeOf,
  resolveDayPlan,
} from "./lib/schedule";
import {
  completedTaskCount,
  computeStreakDays,
  isDayComplete,
  monthStats,
} from "./lib/streak";
import type {
  CheckMap,
  DayOverride,
  ScheduleOverrides,
  StateResponse,
} from "./lib/types";

type Tab = "today" | "calendar" | "schedule";

const TAB_TITLES: Record<Tab, string> = {
  today: "今日清單",
  calendar: "打卡曆",
  schedule: "小計畫",
};

const API_BASE = (import.meta.env.VITE_API_BASE ?? "").replace(/\/+$/, "");
const ASSET_BASE = import.meta.env.BASE_URL || "/";

/** Resolve a public/ asset so it works at the site root (Netlify) and on a subpath (GitHub Pages). */
function asset(path: string): string {
  return ASSET_BASE.replace(/\/?$/, "/") + path.replace(/^\/+/, "");
}

function apiUrl(path: string): string {
  return API_BASE + path;
}

const TOKEN_KEY = "hk-pin-token";
const EMPTY_SCHEDULE: ScheduleOverrides = { days: {}, updatedAt: null };

function cloneChecks(checks: CheckMap): CheckMap {
  const next: CheckMap = {};
  for (const [date, tasks] of Object.entries(checks)) next[date] = { ...tasks };
  return next;
}

function readToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function writeToken(token: string | null) {
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

async function api(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers ?? {});
  const token = readToken();
  if (token) headers.set("Authorization", "Bearer " + token);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  return fetch(apiUrl(path), { ...init, headers });
}

function newTaskId(): string {
  return "custom-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// ---------------- icons ----------------

function IconCheck() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M8 12.3l2.7 2.7L16.2 9.4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconCalendar() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3.5" y="5" width="17" height="15.5" rx="3" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M3.5 10h17M8 3v4M16 3v4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <circle cx="8.5" cy="14" r="1.2" fill="currentColor" />
      <circle cx="12" cy="14" r="1.2" fill="currentColor" />
      <circle cx="15.5" cy="14" r="1.2" fill="currentColor" />
    </svg>
  );
}

function IconList() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4.5" y="3.5" width="15" height="17" rx="3" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M8.5 9h7M8.5 12.5h7M8.5 16h4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function IconLock({ locked }: { locked: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="none" stroke="currentColor" strokeWidth="2" />
      {locked ? (
        <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      ) : (
        <path d="M8 10.5V8a4 4 0 0 1 7.6-1.7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      )}
      <circle cx="12" cy="15.5" r="1.4" fill="currentColor" />
    </svg>
  );
}

function restCardText(plan: { travelNote?: string; restLabel?: "旅" | "休" } | null): string {
  const note = plan?.travelNote ?? "";
  if (note.includes("小琉球")) return "小琉球放假中，今天不做家事，好好玩！";
  if (!note || note === "休息日，今天不排家事，好好放鬆。") {
    return (plan?.restLabel === "旅" ? "旅遊日" : "放假日") + "，今天不做家事，好好放鬆！";
  }
  if (note.includes("今天不做家事")) return note;
  return note.replace(/[。！!\s]+$/, "") + "，今天不做家事，好好放鬆！";
}

// ---------------- celebration ----------------

const CONFETTI_COLORS = [
  "#f4b8c6", // pastel pink
  "#c96d8a", // puce berry
  "#b5567a", // deep berry
  "#e8b04b", // gold
  "#f6d27a", // light gold
  "#f7c9a3", // peach
  "#f5e6d1", // champagne
  "#e58a7a", // coral
];

function Celebration({ onClose }: { onClose: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(onClose, 3200);
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    let raf = 0;
    if (canvas && ctx && !reduceMotion) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = window.innerWidth;
      const H = window.innerHeight;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.scale(dpr, dpr);
      type Piece = {
        x: number; y: number; w: number; h: number; vx: number; vy: number;
        rot: number; vr: number; phase: number; color: string; ribbon: boolean;
        gravity: number; drag: number; born: number; curl: boolean;
      };
      const pick = () => CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)];
      const pieces: Piece[] = [];
      // falling ribbons from the top
      for (let i = 0; i < 64; i++) {
        const ribbon = i % 4 !== 0;
        pieces.push({
          x: Math.random() * W,
          y: -40 - Math.random() * H * 0.7,
          w: ribbon ? 6 + Math.random() * 3 : 7 + Math.random() * 4,
          h: ribbon ? 26 + Math.random() * 20 : 7 + Math.random() * 4,
          vy: 1.6 + Math.random() * 1.8,
          vx: -0.6 + Math.random() * 1.2,
          rot: Math.random() * Math.PI,
          vr: -0.08 + Math.random() * 0.16,
          phase: Math.random() * Math.PI * 2,
          color: pick(),
          ribbon,
          gravity: 0,
          drag: 1,
          born: 0,
          curl: i % 5 === 0,
        });
      }
      // party-popper bursts from the lower left and lower right corners
      const cannons: Array<[number, number, number]> = [
        [-10, H + 10, -Math.PI / 3.2],
        [W + 10, H + 10, -Math.PI + Math.PI / 3.2],
      ];
      for (const [cx, cy, base] of cannons) {
        for (let i = 0; i < 46; i++) {
          const angle = base + (-0.45 + Math.random() * 0.9);
          const speed = 13 + Math.random() * 9;
          const ribbon = i % 5 !== 0;
          pieces.push({
            x: cx,
            y: cy,
            w: ribbon ? 6 + Math.random() * 3 : 7 + Math.random() * 4,
            h: ribbon ? 24 + Math.random() * 18 : 7 + Math.random() * 4,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            rot: Math.random() * Math.PI,
            vr: -0.22 + Math.random() * 0.44,
            phase: Math.random() * Math.PI * 2,
            color: pick(),
            ribbon,
            gravity: 0.32,
            drag: 0.975,
            born: 0,
            curl: i % 4 === 0,
          });
        }
      }
      const start = performance.now();
      const draw = (now: number) => {
        const t = now - start;
        ctx.clearRect(0, 0, W, H);
        const fade = t > 2600 ? Math.max(0, 1 - (t - 2600) / 600) : 1;
        ctx.globalAlpha = fade;
        for (const p of pieces) {
          p.vy += p.gravity;
          p.vy = Math.min(p.vy, 4.2);
          p.vx *= p.drag;
          p.y += p.vy;
          p.x += p.vx + Math.sin(t / 240 + p.phase) * (p.ribbon ? 1.3 : 0.7);
          p.rot += p.vr;
          if (p.y > H + 60) continue;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          // flutter: squash width over time so ribbons look like twisting 彩帶
          const flutter = p.ribbon ? Math.cos(t / 130 + p.phase) : 1;
          ctx.scale(Math.abs(flutter) < 0.18 ? 0.18 * Math.sign(flutter || 1) : flutter, 1);
          ctx.fillStyle = p.color;
          if (p.ribbon && p.curl) {
            // curly streamer ribbon
            ctx.strokeStyle = p.color;
            ctx.lineWidth = p.w * 0.8;
            ctx.lineCap = "round";
            ctx.beginPath();
            const seg = p.h / 4;
            ctx.moveTo(0, -p.h / 2);
            ctx.bezierCurveTo(p.w * 2.2, -p.h / 2 + seg * 0.6, -p.w * 2.2, -p.h / 2 + seg * 1.4, 0, -p.h / 2 + seg * 2);
            ctx.bezierCurveTo(p.w * 2.2, -p.h / 2 + seg * 2.6, -p.w * 2.2, -p.h / 2 + seg * 3.4, 0, p.h / 2);
            ctx.stroke();
          } else if (p.ribbon) {
            ctx.beginPath();
            ctx.moveTo(-p.w / 2, -p.h / 2);
            ctx.quadraticCurveTo(p.w, -p.h / 6, -p.w / 2, p.h / 6);
            ctx.quadraticCurveTo(-p.w * 1.2, p.h / 3, p.w / 2, p.h / 2);
            ctx.lineTo(p.w / 2, -p.h / 2);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.beginPath();
            ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
        if (t < 3300) raf = window.requestAnimationFrame(draw);
      };
      raf = window.requestAnimationFrame(draw);
    }
    return () => {
      window.clearTimeout(timer);
      window.cancelAnimationFrame(raf);
    };
  }, [onClose]);

  return (
    <div className="celebration" role="status" aria-live="polite" onClick={onClose}>
      <canvas ref={canvasRef} className="confetti-canvas" />
      <div className="celebration-card">
        <span className="celebration-sparkle s1" aria-hidden="true">✦</span>
        <span className="celebration-sparkle s2" aria-hidden="true">✧</span>
        <span className="celebration-sparkle s3" aria-hidden="true">✦</span>
        <img src={asset("/icon-512.png")} alt="瓦豆魯迪" className="celebration-dee" />
        <p>今天通通搞定囉，公主殿下最棒！</p>
      </div>
    </div>
  );
}

// ---------------- 今日清單 Kirby pixel frame ----------------

const FRAME_STARS = ["kf-l1", "kf-l2", "kf-l3", "kf-l4", "kf-r1", "kf-r2", "kf-r3", "kf-r4"];

function KirbyFrame() {
  return (
    <div className="kirby-frame" aria-hidden="true">
      {/* dotted pixel-star rails down both sides */}
      {FRAME_STARS.map((cls) => (
        <img key={cls} className={"kf kf-dot " + cls} src={asset("/kirby/frame-star.png")} alt="" draggable={false} />
      ))}
      {/* top edge */}
      <img className="kf kf-tl" src={asset("/kirby/frame-dee.png")} alt="" draggable={false} />
      <img className="kf kf-tr" src={asset("/kirby/frame-kirby-flip.png")} alt="" draggable={false} />
      <img className="kf kf-ts1" src={asset("/kirby/frame-star.png")} alt="" draggable={false} />
      <img className="kf kf-ts2" src={asset("/kirby/frame-star.png")} alt="" draggable={false} />
      {/* bottom edge */}
      <img className="kf kf-bl" src={asset("/kirby/frame-travel.png")} alt="" draggable={false} />
      <img className="kf kf-br" src={asset("/kirby/frame-rest.png")} alt="" draggable={false} />
      <div className="kf-bottom">
        <img className="kf kf-b-star" src={asset("/kirby/frame-star.png")} alt="" draggable={false} />
        <img className="kf kf-b-kirby" src={asset("/kirby/frame-kirby.png")} alt="" draggable={false} />
        <img className="kf kf-b-tomato" src={asset("/kirby/frame-tomato.png")} alt="" draggable={false} />
        <img className="kf kf-b-dee" src={asset("/kirby/frame-dee.png")} alt="" draggable={false} />
        <img className="kf kf-b-star" src={asset("/kirby/frame-star.png")} alt="" draggable={false} />
      </div>
    </div>
  );
}

// ---------------- modal shell ----------------

function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="sheet-header">
          <h2>{title}</h2>
          <button type="button" className="sheet-close" onClick={onClose} aria-label="取消">
            取消
          </button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

// ---------------- PIN keypad ----------------

function PinPad({
  title,
  subtitle,
  error,
  busy,
  onComplete,
  onCancel,
}: {
  title: string;
  subtitle?: string;
  error?: string | null;
  busy?: boolean;
  onComplete: (pin: string) => void;
  onCancel?: () => void;
}) {
  const [pin, setPin] = useState("");
  useEffect(() => {
    if (error) setPin("");
  }, [error]);
  const press = (d: string) => {
    if (busy) return;
    setPin((cur) => {
      if (cur.length >= 4) return cur;
      const next = cur + d;
      if (next.length === 4) window.setTimeout(() => onComplete(next), 80);
      return next;
    });
  };
  return (
    <div className="pin-pad">
      <h2 className="pin-title">{title}</h2>
      {subtitle ? <p className="pin-subtitle">{subtitle}</p> : null}
      <div className={"pin-dots" + (error ? " shake" : "")} aria-label={"已輸入 " + pin.length + " 碼"}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={"pin-dot" + (i < pin.length ? " filled" : "")} />
        ))}
      </div>
      <p className="pin-error" aria-live="polite">
        {error ?? ""}
      </p>
      <div className="pin-keys">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button key={d} type="button" className="pin-key" onClick={() => press(d)}>
            {d}
          </button>
        ))}
        {onCancel ? (
          <button type="button" className="pin-key pin-key-text" onClick={onCancel}>
            取消
          </button>
        ) : (
          <span />
        )}
        <button type="button" className="pin-key" onClick={() => press("0")}>
          0
        </button>
        <button type="button" className="pin-key pin-key-text" onClick={() => setPin((c) => c.slice(0, -1))} aria-label="刪除">
          ⌫
        </button>
      </div>
    </div>
  );
}

// ---------------- main app ----------------

export default function HousekeepingApp() {
  const [todayKey, setTodayKey] = useState(() => taipeiToday());
  const [selectedKey, setSelectedKey] = useState(() => taipeiToday());
  const [tab, setTab] = useState<Tab>("today");
  const [checks, setChecks] = useState<CheckMap>({});
  const [schedule, setSchedule] = useState<ScheduleOverrides>(EMPTY_SCHEDULE);
  const [pinEnabled, setPinEnabled] = useState(false);
  const [locked, setLocked] = useState(false);
  const [lockError, setLockError] = useState<string | null>(null);
  const [booting, setBooting] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saveHint, setSaveHint] = useState("");
  const [celebrate, setCelebrate] = useState(false);
  const closeCelebration = useCallback(() => setCelebrate(false), []);
  const [editorOpen, setEditorOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [pinSheet, setPinSheet] = useState(false);

  const selMonth = parseDateKey(selectedKey);
  const [calendarYear, setCalendarYear] = useState(selMonth.year);
  const [calendarMonth, setCalendarMonth] = useState(selMonth.month);
  const [schedYear, setSchedYear] = useState(selMonth.year);
  const [schedMonth, setSchedMonth] = useState(selMonth.month);

  const dateBarRef = useRef<HTMLDivElement>(null);
  const saveTimer = useRef<number | null>(null);
  const checksRef = useRef<CheckMap>({});
  const scheduleRef = useRef<ScheduleOverrides>(EMPTY_SCHEDULE);

  // keep "today" fresh across midnight while the app stays open
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = taipeiToday();
      setTodayKey((prev) => {
        if (prev !== now) {
          setSelectedKey((sel) => (sel === prev ? now : sel));
        }
        return now;
      });
    }, 30_000);
    return () => window.clearInterval(id);
  }, []);

  function applyState(state: StateResponse) {
    const loaded = state.checks ?? {};
    checksRef.current = loaded;
    setChecks(loaded);
    const sched = state.schedule ?? EMPTY_SCHEDULE;
    scheduleRef.current = { days: sched.days ?? {}, updatedAt: sched.updatedAt ?? null };
    setSchedule(scheduleRef.current);
    setPinEnabled(Boolean(state.pinEnabled));
  }

  async function loadState() {
    try {
      const res = await api("/api/state");
      if (res.status === 401) {
        const body = (await res.json().catch(() => ({}))) as { pinRequired?: boolean };
        if (body.pinRequired) {
          setPinEnabled(true);
          setLocked(true);
          return;
        }
      }
      if (!res.ok) throw new Error("load failed");
      applyState((await res.json()) as StateResponse);
      setLocked(false);
      setError(null);
    } catch {
      setError("讀取打卡紀錄失敗，請重新整理。");
    } finally {
      setBooting(false);
    }
  }

  useEffect(() => {
    void loadState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const plan = resolveDayPlan(selectedKey, schedule);
  const rest = Boolean(plan?.travelNote);

  const dateKeys = useMemo(() => {
    const start = selectedKey < "2026-12-17" ? selectedKey : "2026-12-17";
    let end = "2026-12-31";
    const horizon = addDays(todayKey, 30);
    if (horizon > end) end = horizon;
    if (selectedKey > end) end = addDays(selectedKey, 7);
    return eachDateKey(start, end);
  }, [todayKey, selectedKey]);

  const doneCount = completedTaskCount(selectedKey, checks, schedule);
  const totalCount = plan?.tasks.length ?? 0;
  const dayComplete = isDayComplete(selectedKey, checks, schedule);
  const streakDays = computeStreakDays(todayKey, checks, schedule);

  function centerDateTab(dateKey: string, behavior: ScrollBehavior = "smooth") {
    const bar = dateBarRef.current;
    const el = bar?.querySelector<HTMLElement>('[data-date="' + dateKey + '"]');
    if (!bar || !el) return;
    const barRect = bar.getBoundingClientRect();
    const tabRect = el.getBoundingClientRect();
    const delta = tabRect.left + tabRect.width / 2 - (barRect.left + barRect.width / 2);
    bar.scrollTo({ left: Math.max(0, bar.scrollLeft + delta), behavior });
  }

  useEffect(() => {
    if (tab !== "today" || booting || locked) return;
    const frame = window.requestAnimationFrame(() => centerDateTab(selectedKey, "auto"));
    return () => window.cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, booting, locked, dateKeys.length]);

  function flashSaved() {
    setSaveHint("已存好");
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => setSaveHint(""), 1600);
  }

  async function handleAuthFailure(res: Response): Promise<boolean> {
    if (res.status !== 401) return false;
    const body = (await res.json().catch(() => ({}))) as { pinRequired?: boolean };
    if (body.pinRequired) {
      setPinEnabled(true);
      setLocked(true);
      return true;
    }
    return false;
  }

  async function persist(nextChecks: CheckMap, request: Promise<Response>) {
    setSaveHint("存檔中…");
    const previous = checksRef.current;
    const wasComplete = isDayComplete(selectedKey, previous, scheduleRef.current);
    checksRef.current = nextChecks;
    setChecks(nextChecks);
    try {
      const response = await request;
      if (await handleAuthFailure(response)) {
        checksRef.current = previous;
        setChecks(previous);
        return;
      }
      if (!response.ok) throw new Error("save failed");
      const state = (await response.json()) as StateResponse;
      applyState(state);
      setError(null);
      flashSaved();
      const nowComplete = isDayComplete(selectedKey, state.checks ?? nextChecks, state.schedule ?? scheduleRef.current);
      if (!wasComplete && nowComplete) setCelebrate(true);
    } catch {
      checksRef.current = previous;
      setChecks(previous);
      setSaveHint("");
      setError("儲存失敗，已還原剛才的勾選。");
    }
  }

  function toggleTask(taskId: string) {
    if (!plan || rest) return;
    const next = cloneChecks(checksRef.current);
    const current = Boolean(next[selectedKey]?.[taskId]);
    next[selectedKey] = { ...(next[selectedKey] ?? {}), [taskId]: !current };
    void persist(
      next,
      api("/api/check", { method: "POST", body: JSON.stringify({ date: selectedKey, taskId, checked: !current }) }),
    );
  }

  function toggleDay() {
    if (!plan || rest || plan.tasks.length === 0) return;
    const markDone = !isDayComplete(selectedKey, checksRef.current, scheduleRef.current);
    const next = cloneChecks(checksRef.current);
    next[selectedKey] = { ...(next[selectedKey] ?? {}) };
    for (const task of plan.tasks) next[selectedKey][task.id] = markDone;
    void persist(next, api("/api/day", { method: "POST", body: JSON.stringify({ date: selectedKey, checked: markDone }) }));
  }

  async function saveSchedule(dateKey: string, override: DayOverride | null, mode: "override" | "patch" = "override") {
    setSaveHint("存檔中…");
    try {
      const res = await api("/api/schedule", {
        method: "POST",
        body: JSON.stringify(mode === "patch" ? { date: dateKey, patch: override } : { date: dateKey, override }),
      });
      if (await handleAuthFailure(res)) return false;
      if (!res.ok) throw new Error("save failed");
      applyState((await res.json()) as StateResponse);
      setError(null);
      flashSaved();
      return true;
    } catch {
      setSaveHint("");
      setError("儲存失敗，請稍後再試。");
      return false;
    }
  }

  function selectDate(dateKey: string) {
    setSelectedKey(dateKey);
    window.requestAnimationFrame(() => centerDateTab(dateKey));
  }

  function jumpFromCalendar(dateKey: string) {
    setSelectedKey(dateKey);
    setTab("today");
    window.scrollTo({ top: 0 });
  }

  const streakLabel = "連續 " + streakDays + " 天";

  // ---------- PIN lock screen ----------
  if (locked) {
    return (
      <main className="lock-screen">
        <div className="lock-friends" aria-hidden="true">
          <img src={asset("/kirby/frame-star.png")} alt="" className="lock-star" draggable={false} />
          <img src={asset("/kirby/frame-dee.png")} alt="" className="lock-dee-pixel" draggable={false} />
          <img src={asset("/kirby/frame-kirby.png")} alt="" className="lock-kirby-pixel" draggable={false} />
          <img src={asset("/kirby/frame-star.png")} alt="" className="lock-star" draggable={false} />
        </div>
        <PinPad
          title="小密碼鎖"
          subtitle="請輸入 4 位數密碼"
          error={lockError}
          onComplete={async (pin) => {
            try {
              const res = await fetch(apiUrl("/api/pin"), {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "unlock", pin }),
              });
              const body = (await res.json().catch(() => ({}))) as { token?: string | null; enabled?: boolean };
              if (!res.ok) {
                setLockError("密碼不正確，請再試一次");
                return;
              }
              if (body.token) writeToken(body.token);
              setLockError(null);
              setBooting(true);
              await loadState();
            } catch {
              setLockError("連線失敗，請稍後再試");
            }
          }}
        />
      </main>
    );
  }

  return (
    <div className={"app-frame" + (tab === "today" ? " today-frame" : "")}>
      {tab === "today" ? <KirbyFrame /> : null}
      <header className="top-bar">
        <h1 className="page-title">{TAB_TITLES[tab]}</h1>
        <div className="top-bar-actions">
        <button
          type="button"
          className="lock-button"
          onClick={() => setPinSheet(true)}
          aria-label={pinEnabled ? "小密碼鎖（已上鎖）" : "小密碼鎖"}
        >
          <IconLock locked={pinEnabled} />
        </button>
        </div>
      </header>
      {tab === "today" ? (
        <div className="streak-center">
          <span className="streak-pill header-streak">{streakLabel}</span>
        </div>
      ) : null}

      {error ? <p className="error-banner">{error}</p> : null}

      <main className="tab-content">
        {tab === "today" ? (
          <section className="tab-panel" aria-label="今日清單">
            <div className="date-bar" ref={dateBarRef}>
              <div className="date-bar-inner">
                {dateKeys.map((dateKey) => (
                  <button
                    key={dateKey}
                    type="button"
                    data-date={dateKey}
                    className={"date-tab" + (dateKey === selectedKey ? " active" : "")}
                    onClick={() => selectDate(dateKey)}
                  >
                    {dateBarLabel(dateKey, todayKey)}
                  </button>
                ))}
              </div>
            </div>

            <div className="day-meta">
              <span className="day-meta-text">
                {formatDateText(selectedKey)}
                {plan?.reminderText ? " · " + plan.reminderText : ""}
              </span>
              <span className="day-meta-right">
                {!rest && totalCount > 0 ? (
                  <span className="day-count" aria-label={"完成 " + doneCount + "/" + totalCount}>
                    {doneCount}/{totalCount}
                  </span>
                ) : null}
                <button type="button" className="edit-day-button" onClick={() => setEditorOpen(true)}>
                  調整
                </button>
              </span>
            </div>

            {rest ? (
              <section className="card travel-card rest-card">
                <span className="rest-card-art" aria-hidden="true">
                  <img src={asset("/kirby/frame-star.png")} alt="" className="rest-star" draggable={false} />
                  <img
                    src={plan?.restLabel === "休" ? asset("/kirby/frame-rest.png") : asset("/kirby/frame-travel.png")}
                    alt=""
                    className="rest-hero"
                    draggable={false}
                  />
                  <img src={asset("/kirby/frame-star.png")} alt="" className="rest-star" draggable={false} />
                </span>
                <span className="rest-card-text">{restCardText(plan)}</span>
              </section>
            ) : plan && plan.tasks.length > 0 ? (
              <section className="card task-card">
                {plan.tasks.map((task) => {
                  const checked = Boolean(checks[selectedKey]?.[task.id]);
                  return (
                    <button
                      key={task.id}
                      type="button"
                      className={"task-row" + (checked ? " checked" : "")}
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
                          <TaskIcon id={task.id} className="task-icon" />
                          {task.tag && task.tag !== "每天" ? <span className="task-tag">{task.tag}</span> : null}
                        </span>
                        {task.steps ? <span className="task-steps">{task.steps}</span> : null}
                      </span>
                    </button>
                  );
                })}
              </section>
            ) : (
              <section className="card travel-card">這天還沒有安排小事喔。</section>
            )}

            {!rest ? (
              <div className="action-row">
                <button type="button" className="secondary-button" onClick={() => setAddOpen(true)}>
                  ＋ 加小事
                </button>
                {plan && plan.tasks.length > 0 ? (
                  <button type="button" className="primary-button" onClick={toggleDay}>
                    {dayComplete ? "重勾" : "全部搞定"}
                  </button>
                ) : null}
              </div>
            ) : null}

            <p className={"save-hint" + (saveHint ? " show" : "")} aria-live="polite">
              {saveHint}
            </p>
          </section>
        ) : null}

        {tab === "calendar" ? (
          <CalendarTab
            year={calendarYear}
            month={calendarMonth}
            todayKey={todayKey}
            selectedKey={selectedKey}
            checks={checks}
            schedule={schedule}
            streakDays={streakDays}
            onPrev={() => {
              const n = shiftMonth(calendarYear, calendarMonth, -1);
              setCalendarYear(n.year);
              setCalendarMonth(n.month);
            }}
            onNext={() => {
              const n = shiftMonth(calendarYear, calendarMonth, 1);
              setCalendarYear(n.year);
              setCalendarMonth(n.month);
            }}
            onSelect={jumpFromCalendar}
          />
        ) : null}

        {tab === "schedule" ? (
          <ScheduleTab
            year={schedYear}
            month={schedMonth}
            todayKey={todayKey}
            schedule={schedule}
            onPrev={() => {
              const n = shiftMonth(schedYear, schedMonth, -1);
              setSchedYear(n.year);
              setSchedMonth(n.month);
            }}
            onNext={() => {
              const n = shiftMonth(schedYear, schedMonth, 1);
              setSchedYear(n.year);
              setSchedMonth(n.month);
            }}
            onSelect={jumpFromCalendar}
          />
        ) : null}
      </main>

      <nav className="tab-bar" aria-label="分頁">
        {(
          [
            ["today", "今日清單", <IconCheck key="i" />],
            ["calendar", "打卡曆", <IconCalendar key="i" />],
            ["schedule", "小計畫", <IconList key="i" />],
          ] as Array<[Tab, string, ReactNode]>
        ).map(([id, label, icon]) => (
          <button
            key={id}
            type="button"
            className={"tab-bar-item" + (tab === id ? " active" : "")}
            aria-current={tab === id ? "page" : undefined}
            onClick={() => {
              setTab(id);
              if (id === "calendar") {
                const m = parseDateKey(selectedKey);
                setCalendarYear(m.year);
                setCalendarMonth(m.month);
              }
              window.scrollTo({ top: 0 });
            }}
          >
            <span className="tab-bar-icon">{icon}</span>
            <span className="tab-bar-label">{label}</span>
          </button>
        ))}
      </nav>

      {editorOpen ? (
        <DayEditor
          dateKey={selectedKey}
          schedule={schedule}
          onClose={() => setEditorOpen(false)}
          onSave={async (override) => {
            const ok = await saveSchedule(selectedKey, override, "override");
            if (ok) setEditorOpen(false);
          }}
        />
      ) : null}

      {addOpen ? (
        <AddTaskSheet
          dateKey={selectedKey}
          onClose={() => setAddOpen(false)}
          onAdd={async (title, detail) => {
            const current = scheduleRef.current.days[selectedKey] ?? {};
            const added = [...(current.addedTasks ?? [])];
            const item = { id: newTaskId(), title, ...(detail ? { detail } : {}), badge: "加選" };
            added.push(item);
            const patch: DayOverride = { addedTasks: added };
            if (current.fullTasks) {
              patch.fullTasks = [...current.fullTasks, item];
              delete patch.addedTasks;
            }
            const ok = await saveSchedule(selectedKey, patch, "patch");
            if (ok) setAddOpen(false);
          }}
        />
      ) : null}

      {pinSheet ? (
        <PinSettings
          enabled={pinEnabled}
          onClose={() => setPinSheet(false)}
          onChanged={(enabled) => setPinEnabled(enabled)}
        />
      ) : null}

      {celebrate ? <Celebration onClose={closeCelebration} /> : null}
    </div>
  );
}

// ---------------- calendar tab ----------------

// ---------------- schedule (小計畫) ----------------

const KIRBY_ICON_SRC: Record<PlanIconKey, string> = {
  vacuum: asset("/kirby/vacuum.png"),
  "wash-clothes": asset("/kirby/wash-clothes.png"),
  mop: asset("/kirby/mop.png"),
  bathroom: asset("/kirby/bathroom.png"),
  bedding: asset("/kirby/bedding.png"),
  "litter-box-deep": asset("/kirby/nago-cat.png"),
  "fridge-clean": asset("/kirby/maxim-tomato.png"),
  "filters-appliances": asset("/kirby/cleaning-kirby.png"),
  restock: asset("/kirby/warp-star.png"),
  custom: asset("/kirby/custom.png"),
  travel: asset("/kirby/travel.png"),
  rest: asset("/kirby/rest.png"),
};

/** One consistent sprite per task, shared by 今日清單 and 小計畫. */
const TASK_ICON_SRC: Record<string, string> = {
  cats: asset("/kirby/nago-cat.png"),
  dishes: asset("/kirby/custom.png"),
  "laundry-trash": asset("/kirby/rest.png"),
  vacuum: asset("/kirby/vacuum.png"),
  "wash-clothes": asset("/kirby/wash-clothes.png"),
  mop: asset("/kirby/mop.png"),
  bathroom: asset("/kirby/bathroom.png"),
  bedding: asset("/kirby/bedding.png"),
  "litter-box-deep": asset("/kirby/nago-cat.png"),
  "fridge-clean": asset("/kirby/maxim-tomato.png"),
  "filters-appliances": asset("/kirby/cleaning-kirby.png"),
  restock: asset("/kirby/warp-star.png"),
  travel: asset("/kirby/travel.png"),
  custom: asset("/kirby/custom.png"),
};

function TaskIcon({ id, className }: { id: string; className?: string }) {
  return (
    <img
      className={"task-sprite kirby-icon" + (className ? " " + className : "")}
      src={TASK_ICON_SRC[id] ?? asset("/kirby/custom.png")}
      alt=""
      aria-hidden="true"
      draggable={false}
    />
  );
}

function CatIcon({ className }: { className?: string }) {
  return <TaskIcon id="cats" className={className} />;
}

function KirbyIcon({ kind, className }: { kind: PlanIconKey; className?: string }) {
  return (
    <img
      className={"kirby-icon" + (className ? " " + className : "")}
      src={KIRBY_ICON_SRC[kind]}
      alt=""
      aria-hidden="true"
      draggable={false}
    />
  );
}

const WEEKDAY_LABELS_SHORT = ["日", "一", "二", "三", "四", "五", "六"];

/** Legend under the 小計畫 calendar: every housekeeping task + travel, same sprites as 今日清單. */
const LEGEND: Array<{ id: string; label: string }> = [
  { id: "cats", label: "貓咪照護" },
  { id: "dishes", label: "整理桌面" },
  { id: "laundry-trash", label: "垃圾" },
  { id: "vacuum", label: "吸地板" },
  { id: "wash-clothes", label: "洗衣" },
  { id: "mop", label: "拖地" },
  { id: "bathroom", label: "浴室" },
  { id: "bedding", label: "寢具" },
  { id: "litter-box-deep", label: "貓砂盆大洗" },
  { id: "fridge-clean", label: "冰箱整理" },
  { id: "filters-appliances", label: "濾網與家電" },
  { id: "restock", label: "日常補貨" },
  { id: "travel", label: "旅遊" },
];

const BIG_TASKS: Array<{ id: string; title: string; note: string }> = [
  { id: "filters-appliances", title: "濾網與家電", note: "濾網洗淨晾乾" },
  { id: "litter-box-deep", title: "貓砂盆大洗", note: "刷洗換新砂" },
  { id: "fridge-clean", title: "冰箱整理", note: "清過期・擦層板" },
  { id: "restock", title: "日常補貨", note: "紙品・貓砂・飼料" },
];

function ScheduleTab({
  year,
  month,
  todayKey,
  schedule,
  onPrev,
  onNext,
  onSelect,
}: {
  year: number;
  month: number;
  todayKey: string;
  schedule: ScheduleOverrides;
  onPrev: () => void;
  onNext: () => void;
  onSelect: (dateKey: string) => void;
}) {
  const cells = monthGridCells(year, month, schedule);
  const periods = monthRestPeriods(year, month, schedule);
  const hasCustom = cells.some((c) => c?.icons.includes("custom"));
  const legend = hasCustom ? [...LEGEND, { id: "custom", label: "加的小事" }] : LEGEND;
  return (
    <section className="tab-panel" aria-label="小計畫">
      <section className="card panel-card plan-card">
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
        <div className="calendar-weekdays plan-weekdays">
          {WEEKDAY_HEADERS.map((label) => (
            <span key={label}>{label}</span>
          ))}
        </div>
        <div className="plan-grid">
          {cells.map((cell, index) => {
            if (!cell) return <div key={"empty-" + index} className="plan-cell empty" />;
            const className = [
              "plan-cell",
              cell.dateKey === todayKey ? "today" : "",
              cell.rest ? "rest" : "",
              cell.beforeStart ? "before" : "",
            ]
              .filter(Boolean)
              .join(" ");
            const wd = WEEKDAY_LABELS_SHORT[weekdayIndex(cell.dateKey)];
            return (
              <button
                key={cell.dateKey}
                type="button"
                className={className}
                onClick={() => onSelect(cell.dateKey)}
                aria-label={month + "/" + cell.day + "（" + wd + "）" + (cell.label ? " " + cell.label : "")}
              >
                <span className="plan-day">{cell.day}</span>
                <span className={"plan-icons" + (cell.icons.length > 2 ? " many" : "")}>
                  {cell.icons.map((kind) => (
                    <KirbyIcon key={kind} kind={kind} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
        <div className="plan-legend" aria-label="圖示說明">
          {legend.map((item) => (
            <span key={item.id} className="plan-legend-item">
              <TaskIcon id={item.id} />
              {item.label}
            </span>
          ))}
        </div>
        {periods.length > 0 ? (
          <div className="plan-periods">
            {periods.map((p) => (
              <span key={p} className="plan-period">
                <KirbyIcon kind="travel" />
                {p}
              </span>
            ))}
          </div>
        ) : null}
      </section>

      <section className="card panel-card big-card">
        <h2 className="panel-title big-title">月初 1–10 號大掃除</h2>
        <div className="big-grid">
          {BIG_TASKS.map((item) => (
            <div key={item.title} className="big-tile">
              <TaskIcon id={item.id} className="big-icon" />
              <span className="big-copy">
                <strong>{item.title}</strong>
                <small>{item.note}</small>
              </span>
            </div>
          ))}
        </div>
      </section>
    </section>
  );
}

function CalendarTab({
  year,
  month,
  todayKey,
  selectedKey,
  checks,
  schedule,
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
  schedule: ScheduleOverrides;
  streakDays: number;
  onPrev: () => void;
  onNext: () => void;
  onSelect: (dateKey: string) => void;
}) {
  const firstWeekday = weekdayIndex(toDateKey(year, month, 1));
  const totalDays = daysInMonth(year, month);
  const stats = monthStats(year, month, todayKey, checks, schedule);
  const cells: Array<string | null> = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: totalDays }, (_, index) => toDateKey(year, month, index + 1)),
  ];

  return (
    <section className="tab-panel" aria-label="打卡曆">
      <div className="stats-strip" role="group" aria-label="打卡統計">
        <div className="stat-item">
          <span className="stat-value">{streakDays}</span>
          <span className="stat-label">連續天數</span>
        </div>
        <div className="stat-item">
          <span className="stat-value">{stats.completedDays}</span>
          <span className="stat-label">本月完成</span>
        </div>
        <div className="stat-item">
          <span className="stat-value">{stats.completionRate}%</span>
          <span className="stat-label">完成率</span>
        </div>
      </div>

      <section className="card panel-card">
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
            if (!dateKey) return <div key={"empty-" + index} className="calendar-cell empty" />;
            const restDay = isRestDayResolved(dateKey, schedule);
            const plan = resolveDayPlan(dateKey, schedule);
            const done = isDayComplete(dateKey, checks, schedule);
            const className = [
              "calendar-cell",
              dateKey === todayKey ? "today" : "",
              dateKey === selectedKey ? "selected" : "",
              done ? "done" : "",
              restDay ? "travel" : "",
            ]
              .filter(Boolean)
              .join(" ");
            return (
              <button key={dateKey} type="button" className={className} onClick={() => onSelect(dateKey)}>
                {restDay ? (plan?.restLabel ?? "休") : parseDateKey(dateKey).day}
              </button>
            );
          })}
        </div>
        <p className="calendar-hint">點日期可以直接跳過去看喔</p>
      </section>

      <section className="card panel-card">
        <h2 className="panel-title">本月小事統計</h2>
        {stats.taskCounts.length === 0 ? (
          <p className="empty-note">這個月還沒有紀錄喔</p>
        ) : (
          <div className="task-count-grid">
            {stats.taskCounts.map((t) => {
              const pct = t.scheduled > 0 ? Math.min(100, Math.round((t.count / t.scheduled) * 100)) : 0;
              return (
                <div key={t.id} className="task-count-tile">
                  <div className="task-count-head">
                    <TaskIcon id={t.id} className="task-count-icon" />
                    <span className="task-count-name">{t.title}</span>
                    <span className="task-count">{t.scheduled > 0 ? t.count + "/" + t.scheduled : t.count + " 次"}</span>
                  </div>
                  <div className="task-count-bar" aria-hidden="true">
                    <span style={{ width: pct + "%" }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </section>
  );
}

// ---------------- day editor ----------------

function DayEditor({
  dateKey,
  schedule,
  onClose,
  onSave,
}: {
  dateKey: string;
  schedule: ScheduleOverrides;
  onClose: () => void;
  onSave: (override: DayOverride | null) => Promise<void>;
}) {
  const existing = schedule.days[dateKey] ?? {};
  const plan = resolveDayPlan(dateKey, schedule);
  const basePlan = resolveDayPlan(dateKey, { days: {} });
  const defaultRest = Boolean(basePlan?.travelNote);
  const [reminder, setReminder] = useState(() => {
    const t = existing.reminderTime ?? reminderTimeOf(plan);
    return /^\d{1,2}:\d{2}$/.test(t) ? t.padStart(5, "0") : "";
  });
  const reminderIsText = (() => {
    const t = existing.reminderTime ?? reminderTimeOf(plan);
    return Boolean(t) && !/^\d{1,2}:\d{2}$/.test(t);
  })();
  const [reminderText, setReminderText] = useState(() => existing.reminderTime ?? reminderTimeOf(plan));
  const [isRest, setIsRest] = useState(Boolean(plan?.travelNote));
  const [restNote, setRestNote] = useState(existing.restNote ?? (plan?.travelNote && defaultRest ? plan.travelNote : ""));
  const [hidden, setHidden] = useState<string[]>(existing.hiddenTaskIds ?? []);
  const [added, setAdded] = useState(existing.addedTasks ?? []);
  const [fullTasks, setFullTasks] = useState(existing.fullTasks);
  const [saving, setSaving] = useState(false);

  const defaultTasks = basePlan?.tasks ?? [];

  async function save() {
    setSaving(true);
    const ov: DayOverride = { ...existing };
    if (reminderIsText) {
      if (reminderText.trim()) ov.reminderTime = reminderText.trim();
    } else if (reminder) {
      ov.reminderTime = reminder;
    }
    if (isRest !== defaultRest) ov.isRestDay = isRest;
    else delete ov.isRestDay;
    if (isRest && restNote.trim()) ov.restNote = restNote.trim();
    if (!isRest) {
      // keep note stored only if custom
    }
    if (hidden.length) ov.hiddenTaskIds = hidden;
    else delete ov.hiddenTaskIds;
    if (added.length) ov.addedTasks = added;
    else delete ov.addedTasks;
    if (fullTasks) ov.fullTasks = fullTasks;
    await onSave(Object.keys(ov).length ? ov : null);
    setSaving(false);
  }

  return (
    <Sheet title={"調整這天 · " + formatDateText(dateKey)} onClose={onClose}>
      <div className="field">
        <label htmlFor="reminder-input">提醒時間</label>
        {reminderIsText ? (
          <input
            id="reminder-input"
            type="text"
            value={reminderText}
            onChange={(e) => setReminderText(e.target.value)}
            placeholder="例如 16:30"
          />
        ) : (
          <input id="reminder-input" type="time" value={reminder} onChange={(e) => setReminder(e.target.value)} />
        )}
      </div>

      <div className="field field-row">
        <span>設為放假／旅遊日</span>
        <button
          type="button"
          role="switch"
          aria-checked={isRest}
          className={"switch" + (isRest ? " on" : "")}
          onClick={() => setIsRest((v) => !v)}
        >
          <span className="switch-knob" />
        </button>
      </div>

      {isRest ? (
        <div className="field">
          <label htmlFor="rest-note">放假備註</label>
          <input
            id="rest-note"
            type="text"
            value={restNote}
            onChange={(e) => setRestNote(e.target.value)}
            placeholder="例如 休假休息"
          />
        </div>
      ) : (
        <div className="field">
          <span className="field-label">這天的小事</span>
          {fullTasks ? (
            <ul className="edit-task-list">
              {fullTasks.map((t) => (
                <li key={t.id}>
                  <span>{t.title}</span>
                  <button type="button" className="mini-button danger" onClick={() => setFullTasks(fullTasks.filter((x) => x.id !== t.id))}>
                    刪除
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="edit-task-list">
              {defaultTasks.map((t) => {
                const isHidden = hidden.includes(t.id);
                return (
                  <li key={t.id} className={isHidden ? "is-hidden" : ""}>
                    <span>
                      {t.title}
                      {isHidden ? <em>（已隱藏）</em> : null}
                    </span>
                    <button
                      type="button"
                      className="mini-button"
                      onClick={() => setHidden(isHidden ? hidden.filter((x) => x !== t.id) : [...hidden, t.id])}
                    >
                      {isHidden ? "恢復" : "隱藏"}
                    </button>
                  </li>
                );
              })}
              {added.map((t) => (
                <li key={t.id}>
                  <span>
                    {t.title}
                    <em>（新增）</em>
                  </span>
                  <button type="button" className="mini-button danger" onClick={() => setAdded(added.filter((x) => x.id !== t.id))}>
                    刪除
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <button type="button" className="primary-button" disabled={saving} onClick={() => void save()}>
        {saving ? "存檔中…" : "存好"}
      </button>
      {Object.keys(existing).length ? (
        <button
          type="button"
          className="text-button"
          disabled={saving}
          onClick={() => {
            setSaving(true);
            void onSave(null).finally(() => setSaving(false));
          }}
        >
          還原原本安排
        </button>
      ) : null}
    </Sheet>
  );
}

// ---------------- add task ----------------

function AddTaskSheet({
  dateKey,
  onClose,
  onAdd,
}: {
  dateKey: string;
  onClose: () => void;
  onAdd: (title: string, detail: string) => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [saving, setSaving] = useState(false);
  return (
    <Sheet title={"加一件小事 · " + formatDateText(dateKey)} onClose={onClose}>
      <div className="field">
        <label htmlFor="new-task-title">想做什麼</label>
        <input
          id="new-task-title"
          type="text"
          value={title}
          maxLength={40}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="例如 補貓砂"
        />
      </div>
      <div className="field">
        <label htmlFor="new-task-detail">小備註（可不填）</label>
        <input
          id="new-task-detail"
          type="text"
          value={detail}
          maxLength={80}
          onChange={(e) => setDetail(e.target.value)}
          placeholder="例如 倒掉舊砂換新砂"
        />
      </div>
      <button
        type="button"
        className="primary-button"
        disabled={!title.trim() || saving}
        onClick={() => {
          setSaving(true);
          void onAdd(title.trim(), detail.trim()).finally(() => setSaving(false));
        }}
      >
        {saving ? "存檔中…" : "加入"}
      </button>
    </Sheet>
  );
}

// ---------------- PIN settings ----------------

type PinStep = "menu" | "set" | "set-confirm" | "change-current" | "change-new" | "change-confirm" | "remove";

function PinSettings({
  enabled,
  onClose,
  onChanged,
}: {
  enabled: boolean;
  onClose: () => void;
  onChanged: (enabled: boolean) => void;
}) {
  const [step, setStep] = useState<PinStep>("menu");
  const [first, setFirst] = useState("");
  const [current, setCurrent] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function post(body: Record<string, unknown>) {
    setBusy(true);
    try {
      const res = await api("/api/pin", { method: "POST", body: JSON.stringify(body) });
      const data = (await res.json().catch(() => ({}))) as { token?: string | null; error?: string; enabled?: boolean };
      return { ok: res.ok, data };
    } finally {
      setBusy(false);
    }
  }

  const cancel = () => {
    setError(null);
    setStep("menu");
  };

  let content: ReactNode;
  if (step === "menu") {
    content = (
      <div className="pin-menu">
        <p className="pin-status">{enabled ? "小密碼鎖目前是開著的。" : "目前沒有設定密碼，打開就能直接使用喔。"}</p>
        {message ? <p className="pin-message">{message}</p> : null}
        {!enabled ? (
          <button type="button" className="primary-button" onClick={() => setStep("set")}>
            設個 4 位數密碼
          </button>
        ) : (
          <>
            <button type="button" className="primary-button" onClick={() => setStep("change-current")}>
              換密碼
            </button>
            <button type="button" className="secondary-button" onClick={() => setStep("remove")}>
              關掉密碼鎖
            </button>
          </>
        )}
      </div>
    );
  } else if (step === "set") {
    content = (
      <PinPad
        title="設個 4 位數密碼"
        subtitle="請輸入 4 位數字"
        error={error}
        onCancel={cancel}
        onComplete={(pin) => {
          setFirst(pin);
          setError(null);
          setStep("set-confirm");
        }}
      />
    );
  } else if (step === "set-confirm") {
    content = (
      <PinPad
        title="再輸入一次"
        subtitle="確認新密碼"
        error={error}
        busy={busy}
        onCancel={cancel}
        onComplete={async (pin) => {
          if (pin !== first) {
            setError("兩次輸入不一樣，請重新輸入");
            setStep("set");
            return;
          }
          const { ok, data } = await post({ action: "set", pin });
          if (!ok) {
            setError(data.error ?? "設定失敗");
            return;
          }
          if (data.token) writeToken(data.token);
          onChanged(true);
          setMessage("密碼設好囉，這支手機之後會自動記住。");
          setStep("menu");
        }}
      />
    );
  } else if (step === "change-current") {
    content = (
      <PinPad
        title="換密碼"
        subtitle="請輸入目前的密碼"
        error={error}
        onCancel={cancel}
        onComplete={(pin) => {
          setCurrent(pin);
          setError(null);
          setStep("change-new");
        }}
      />
    );
  } else if (step === "change-new") {
    content = (
      <PinPad
        title="新密碼"
        subtitle="請輸入新的 4 位數字"
        error={error}
        onCancel={cancel}
        onComplete={(pin) => {
          setFirst(pin);
          setError(null);
          setStep("change-confirm");
        }}
      />
    );
  } else if (step === "change-confirm") {
    content = (
      <PinPad
        title="再輸入一次"
        subtitle="確認新密碼"
        error={error}
        busy={busy}
        onCancel={cancel}
        onComplete={async (pin) => {
          if (pin !== first) {
            setError("兩次輸入不一樣，請重新輸入");
            setStep("change-new");
            return;
          }
          const { ok, data } = await post({ action: "change", currentPin: current, pin });
          if (!ok) {
            setError(data.error ?? "更改失敗");
            if (data.error?.includes("目前")) setStep("change-current");
            return;
          }
          if (data.token) writeToken(data.token);
          onChanged(true);
          setMessage("密碼換好囉。");
          setStep("menu");
        }}
      />
    );
  } else {
    content = (
      <PinPad
        title="關掉密碼鎖"
        subtitle="請輸入目前的密碼"
        error={error}
        busy={busy}
        onCancel={cancel}
        onComplete={async (pin) => {
          const { ok, data } = await post({ action: "remove", currentPin: pin });
          if (!ok) {
            setError(data.error ?? "移除失敗");
            return;
          }
          writeToken(null);
          onChanged(false);
          setMessage("小密碼鎖已經關掉囉。");
          setStep("menu");
        }}
      />
    );
  }

  return (
    <Sheet title="小密碼鎖" onClose={onClose}>
      {content}
    </Sheet>
  );
}
