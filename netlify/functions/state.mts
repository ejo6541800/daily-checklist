import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { isDateKey } from "../../src/lib/dates";
import {
  isKnownTaskResolved,
  normalizeSchedule,
  resolveDayPlan,
} from "../../src/lib/schedule";
import type {
  AppState,
  CheckMap,
  DayOverride,
  OverrideTask,
  ScheduleOverrides,
} from "../../src/lib/types";
import {
  createPinConfig,
  isValidPin,
  isValidSession,
  issueSession,
  revokeSession,
  verifyPin,
  type PinConfig,
} from "./pin";

const STORE_NAME = "housekeeping-checkin";
const STATE_KEY = "state";
const SCHEDULE_KEY = "schedule-overrides";
const PIN_KEY = "pin-config";

function store() {
  return getStore({ name: STORE_NAME, consistency: "strong" });
}

async function readState(): Promise<AppState> {
  const saved = (await store().get(STATE_KEY, { type: "json" })) as AppState | null;
  return { checks: saved?.checks ?? {}, updatedAt: saved?.updatedAt ?? null };
}

async function writeState(checks: CheckMap): Promise<AppState> {
  const state: AppState = { checks, updatedAt: new Date().toISOString() };
  await store().setJSON(STATE_KEY, state);
  return state;
}

async function readSchedule(): Promise<ScheduleOverrides> {
  const saved = await store().get(SCHEDULE_KEY, { type: "json" });
  return normalizeSchedule(saved);
}

async function writeSchedule(schedule: ScheduleOverrides): Promise<ScheduleOverrides> {
  const next = { days: schedule.days, updatedAt: new Date().toISOString() };
  await store().setJSON(SCHEDULE_KEY, next);
  return next;
}

async function readPin(): Promise<PinConfig> {
  const saved = (await store().get(PIN_KEY, { type: "json" })) as PinConfig | null;
  return saved && typeof saved === "object" ? saved : { enabled: false };
}

async function writePin(config: PinConfig): Promise<void> {
  await store().setJSON(PIN_KEY, { ...config, updatedAt: new Date().toISOString() });
}

function json(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

async function readBody(req: Request): Promise<Record<string, unknown>> {
  try {
    const body = await req.json();
    return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function tokenFrom(req: Request): string | null {
  const header = req.headers.get("authorization") ?? "";
  const m = header.match(/^Bearer\s+(.+)$/i);
  if (m) return m[1].trim();
  const alt = req.headers.get("x-hk-token");
  return alt ? alt.trim() : null;
}

async function fullState() {
  const [state, schedule, pin] = await Promise.all([readState(), readSchedule(), readPin()]);
  return { checks: state.checks, updatedAt: state.updatedAt, schedule, pinEnabled: Boolean(pin.enabled) };
}

// ---------- schedule override validation ----------

function cleanText(value: unknown, max = 120): string | undefined {
  if (typeof value !== "string") return undefined;
  return value.trim().slice(0, max);
}

function cleanTasks(value: unknown): OverrideTask[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out: OverrideTask[] = [];
  for (const raw of value.slice(0, 40)) {
    if (!raw || typeof raw !== "object") continue;
    const t = raw as Record<string, unknown>;
    const id = cleanText(t.id, 60);
    const title = cleanText(t.title, 60);
    if (!id || !title) continue;
    const item: OverrideTask = { id, title };
    const detail = cleanText(t.detail, 160);
    const badge = cleanText(t.badge, 12);
    if (detail) item.detail = detail;
    if (badge) item.badge = badge;
    out.push(item);
  }
  return out;
}

function cleanOverride(value: unknown): DayOverride | null {
  if (value === null) return null;
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const ov: DayOverride = {};
  const reminderTime = cleanText(v.reminderTime, 30);
  if (reminderTime !== undefined) ov.reminderTime = reminderTime;
  if (typeof v.isRestDay === "boolean") ov.isRestDay = v.isRestDay;
  const restLabel = cleanText(v.restLabel, 4);
  if (restLabel) ov.restLabel = restLabel;
  const restNote = cleanText(v.restNote, 120);
  if (restNote !== undefined) ov.restNote = restNote;
  const added = cleanTasks(v.addedTasks);
  if (added) ov.addedTasks = added;
  if (Array.isArray(v.hiddenTaskIds)) {
    ov.hiddenTaskIds = v.hiddenTaskIds
      .filter((x): x is string => typeof x === "string")
      .map((x) => x.slice(0, 60))
      .slice(0, 40);
  }
  if (v.taskEdits && typeof v.taskEdits === "object") {
    const edits: Record<string, { title?: string; detail?: string }> = {};
    for (const [id, e] of Object.entries(v.taskEdits as Record<string, unknown>)) {
      if (!e || typeof e !== "object") continue;
      const ee = e as Record<string, unknown>;
      const entry: { title?: string; detail?: string } = {};
      const title = cleanText(ee.title, 60);
      const detail = cleanText(ee.detail, 160);
      if (title) entry.title = title;
      if (detail !== undefined) entry.detail = detail;
      edits[id.slice(0, 60)] = entry;
    }
    ov.taskEdits = edits;
  }
  const full = cleanTasks(v.fullTasks);
  if (full) ov.fullTasks = full;
  return ov;
}

function isEmptyOverride(ov: DayOverride): boolean {
  return Object.keys(ov).length === 0;
}

// ---------- handler ----------

// ---------- CORS (GitHub Pages frontend -> Netlify Functions API) ----------

const GITHUB_PAGES_ORIGIN = "https://ejo6541800.github.io";

function isAllowedOrigin(origin: string): boolean {
  if (origin === GITHUB_PAGES_ORIGIN) return true;
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

function corsHeaders(req: Request): Record<string, string> {
  const headers: Record<string, string> = { Vary: "Origin" };
  const origin = req.headers.get("origin") ?? "";
  if (origin && isAllowedOrigin(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    // Authorization carries the PIN session token; X-Pin-Token / X-Hk-Token are accepted alternates.
    headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization, X-Pin-Token, X-Hk-Token";
    headers["Access-Control-Max-Age"] = "86400";
  }
  return headers;
}

function withCors(req: Request, res: Response): Response {
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(corsHeaders(req))) {
    if (k === "Vary" && headers.has("Vary")) {
      const cur = headers.get("Vary") ?? "";
      if (!/\borigin\b/i.test(cur)) headers.set("Vary", cur + ", Origin");
    } else {
      headers.set(k, v);
    }
  }
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

async function handleRequest(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const route = url.pathname.replace(/\/+$/, "").replace(/^\/\.netlify\/functions\/state/, "/api/state");

  try {
    const pin = await readPin();
    const token = tokenFrom(req);

    if (route === "/api/pin") {
      if (req.method === "GET") {
        const unlocked = !pin.enabled || (await isValidSession(token, pin));
        return json({ enabled: Boolean(pin.enabled), unlocked });
      }
      if (req.method !== "POST") return json({ error: "不支援的請求" }, 405);
      const body = await readBody(req);
      const action = typeof body.action === "string" ? body.action : "";

      if (action === "unlock") {
        if (!pin.enabled) return json({ enabled: false, token: null });
        const candidate = typeof body.pin === "string" ? body.pin : "";
        if (!isValidPin(candidate) || !(await verifyPin(candidate, pin))) {
          await new Promise((r) => setTimeout(r, 400));
          return json({ error: "密碼不正確" }, 401);
        }
        const issued = await issueSession(pin);
        await writePin(issued.config);
        return json({ enabled: true, token: issued.token });
      }

      if (action === "lock") {
        if (pin.enabled) await writePin(await revokeSession(token, pin));
        return json({ ok: true });
      }

      if (action === "set") {
        if (pin.enabled) return json({ error: "已經設定過密碼" }, 400);
        if (!isValidPin(body.pin)) return json({ error: "請輸入 4 位數字" }, 400);
        const created = await createPinConfig(body.pin);
        const issued = await issueSession(created);
        await writePin(issued.config);
        return json({ enabled: true, token: issued.token });
      }

      if (action === "change") {
        if (!pin.enabled) return json({ error: "尚未設定密碼" }, 400);
        const authed = (await isValidSession(token, pin)) || (isValidPin(body.currentPin) && (await verifyPin(body.currentPin, pin)));
        if (!authed) return json({ error: "目前的密碼不正確" }, 401);
        if (!isValidPin(body.pin)) return json({ error: "請輸入 4 位數字" }, 400);
        const created = await createPinConfig(body.pin);
        const issued = await issueSession(created);
        await writePin(issued.config);
        return json({ enabled: true, token: issued.token });
      }

      if (action === "remove") {
        if (!pin.enabled) return json({ enabled: false });
        const authed = (await isValidSession(token, pin)) || (isValidPin(body.currentPin) && (await verifyPin(body.currentPin, pin)));
        if (!authed) return json({ error: "目前的密碼不正確" }, 401);
        await writePin({ enabled: false, sessions: [] });
        return json({ enabled: false });
      }

      return json({ error: "不支援的操作" }, 400);
    }

    // All other routes require a valid session only when a PIN is enabled.
    if (pin.enabled && !(await isValidSession(token, pin))) {
      return json({ error: "需要輸入密碼", pinRequired: true }, 401);
    }

    if (route === "/api/state") {
      if (req.method !== "GET") return json({ error: "不支援的請求" }, 405);
      return json(await fullState());
    }

    if (req.method !== "POST") return json({ error: "不支援的請求" }, 405);
    const body = await readBody(req);
    const date = typeof body.date === "string" ? body.date : "";
    const checked = body.checked;

    if (route === "/api/check") {
      const taskId = typeof body.taskId === "string" ? body.taskId : "";
      if (!isDateKey(date) || !taskId || typeof checked !== "boolean") {
        return json({ error: "缺少打卡資料" }, 400);
      }
      const schedule = await readSchedule();
      if (!isKnownTaskResolved(date, taskId, schedule)) return json({ error: "找不到這項家事" }, 400);
      const current = await readState();
      const checks: CheckMap = { ...current.checks };
      checks[date] = { ...(checks[date] ?? {}), [taskId]: checked };
      await writeState(checks);
      return json(await fullState());
    }

    if (route === "/api/day") {
      if (!isDateKey(date) || typeof checked !== "boolean") {
        return json({ error: "缺少日期資料" }, 400);
      }
      const schedule = await readSchedule();
      const plan = resolveDayPlan(date, schedule);
      if (!plan) return json({ error: "日期不正確" }, 400);
      const current = await readState();
      const checks: CheckMap = { ...current.checks };
      const day: Record<string, boolean> = { ...(checks[date] ?? {}) };
      for (const task of plan.tasks) day[task.id] = checked;
      checks[date] = day;
      await writeState(checks);
      return json(await fullState());
    }

    if (route === "/api/schedule") {
      // Body: { date, override } or { date, patch } or { days: { [date]: override } }.
      // override === null removes that day's override. patch merges into existing override.
      const schedule = await readSchedule();
      const days = { ...schedule.days };

      const applyOne = (key: string, value: unknown, merge: boolean): string | null => {
        if (!isDateKey(key)) return "日期不正確";
        if (value === null) {
          delete days[key];
          return null;
        }
        const cleaned = cleanOverride(value);
        if (!cleaned) return "排程資料不正確";
        const next = merge ? { ...(days[key] ?? {}), ...cleaned } : cleaned;
        if (isEmptyOverride(next)) delete days[key];
        else days[key] = next;
        return null;
      };

      if (body.days && typeof body.days === "object") {
        for (const [key, value] of Object.entries(body.days as Record<string, unknown>)) {
          const err = applyOne(key, value, false);
          if (err) return json({ error: err }, 400);
        }
      } else if (typeof body.date === "string") {
        if ("override" in body) {
          const err = applyOne(body.date, body.override, false);
          if (err) return json({ error: err }, 400);
        } else if ("patch" in body) {
          const err = applyOne(body.date, body.patch, true);
          if (err) return json({ error: err }, 400);
        } else {
          return json({ error: "缺少排程資料" }, 400);
        }
      } else {
        return json({ error: "缺少排程資料" }, 400);
      }

      await writeSchedule({ days });
      return json(await fullState());
    }

    return json({ error: "找不到這個路徑" }, 404);
  } catch (error) {
    console.error(error);
    return json({ error: "伺服器暫時無法處理，請稍後再試。" }, 500);
  }
};

export default async (req: Request) => {
  // Preflight: answer before touching Blobs.
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: { ...corsHeaders(req), "Cache-Control": "no-store" } });
  }
  return withCors(req, await handleRequest(req));
};

export const config: Config = {
  path: ["/api/state", "/api/check", "/api/day", "/api/schedule", "/api/pin"],
};
