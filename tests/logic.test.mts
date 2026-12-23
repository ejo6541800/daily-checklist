import { computeStreakDays, isDayComplete, monthStats } from "./src/lib/streak";
import { resolveDayPlan, monthScheduleRows, isRestDayResolved } from "./src/lib/schedule";
import { createPinConfig, verifyPin, issueSession, isValidSession, isValidPin } from "./netlify/functions/pin";
import type { CheckMap, ScheduleOverrides } from "./src/lib/types";

let fails = 0;
function eq(name: string, got: unknown, exp: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(exp);
  if (!ok) fails++;
  console.log(ok ? "PASS" : "FAIL", name, "got", JSON.stringify(got), "expected", JSON.stringify(exp));
}
const done = (d: string, checks: CheckMap, s?: ScheduleOverrides) => {
  const p = resolveDayPlan(d, s)!;
  checks[d] = Object.fromEntries(p.tasks.map((t) => [t.id, true]));
};

// Real production-like data (12/17-12/22)
const real: CheckMap = {
  "2026-12-17": { cats: true, dishes: true },
  "2026-12-18": { cats: true, dishes: true, "laundry-trash": true },
  "2026-12-19": { cats: true, dishes: true, "laundry-trash": true, vacuum: false, "wash-clothes": true },
  "2026-12-20": { cats: true, dishes: true },
  "2026-12-21": { cats: true, dishes: true, vacuum: true, "laundry-trash": true },
  "2026-12-22": { cats: true, dishes: true, "laundry-trash": true },
};
eq("12/22 complete", isDayComplete("2026-12-22", real), true);
eq("12/21 complete", isDayComplete("2026-12-21", real), true);
eq("midnight rollover: 12/23 0/4, yesterday done -> streak from yesterday", computeStreakDays("2026-12-23", real), 2);
eq("12/22 itself", computeStreakDays("2026-12-22", real), 2);

const c6: CheckMap = {};
for (const d of ["2026-12-17","2026-12-18","2026-12-19","2026-12-20","2026-12-21","2026-12-22"]) done(d, c6);
eq("6 days done, 12/23 untouched -> 6", computeStreakDays("2026-12-23", c6), 6);
done("2026-12-23", c6);
eq("6 days + today done -> 7", computeStreakDays("2026-12-23", c6), 7);

// travel bridging
const t: CheckMap = {};
done("2026-12-24", t);
eq("on travel day 12/26, 24 done -> 1", computeStreakDays("2026-12-26", t), 1);
eq("12/28 not done, 24 done -> 1", computeStreakDays("2026-12-28", t), 1);
done("2026-12-28", t);
eq("12/24 & 12/28 done across travel -> 2", computeStreakDays("2026-12-28", t), 2);
const t2: CheckMap = {};
done("2026-12-28", t2);
eq("travel only before, no completed before -> 1", computeStreakDays("2026-12-28", t2), 1);
const t3: CheckMap = {};
eq("travel days only, nothing done -> 0", computeStreakDays("2026-12-26", t3), 0);

// user-marked rest day bridges
const ur: ScheduleOverrides = { days: { "2026-12-23": { isRestDay: true, restNote: "休假休息" } } };
const u: CheckMap = {};
done("2026-12-22", u);
eq("user rest day 12/23 bridges", computeStreakDays("2026-12-23", u, ur), 1);
eq("user rest day 12/23 resolved rest", isRestDayResolved("2026-12-23", ur), true);
eq("user rest label", resolveDayPlan("2026-12-23", ur)?.restLabel, "休");
// default travel un-marked
const un: ScheduleOverrides = { days: { "2026-12-26": { isRestDay: false } } };
eq("travel day unmarked -> not rest", isRestDayResolved("2026-12-26", un), false);
eq("travel day unmarked -> has tasks", (resolveDayPlan("2026-12-26", un)?.tasks.length ?? 0) > 0, true);

// multi-month generation
const jan1 = resolveDayPlan("2027-01-01", null)!;
eq("Jan 1 2027 reminder", jan1.reminderText, "16:30 提醒");
eq("Jan 1 2027 tasks (daily)", jan1.tasks.map((x) => x.id), ["cats", "dishes", "laundry-trash"]);
const jan2 = resolveDayPlan("2027-01-02", null)!;
eq("Jan 2 2027 Saturday tasks (daily + vacuum + weekly)", jan2.tasks.map((x) => x.id), ["cats", "dishes", "laundry-trash", "vacuum", "wash-clothes", "mop"]);
const dec23 = resolveDayPlan("2026-12-23", null)!;
eq("Dec 23 reminder unchanged", dec23.reminderText, "16:30 提醒");
eq("Dec 25 travel", resolveDayPlan("2026-12-25", null)?.travelNote, "小琉球旅遊日，今天不排家事，好好放鬆。");
const ov: ScheduleOverrides = { days: { "2027-01-03": { reminderTime: "20:30", addedTasks: [{ id: "custom-1", title: "補貓砂" }], hiddenTaskIds: ["bathroom"] } } };
const j3 = resolveDayPlan("2027-01-03", ov)!;
eq("override reminder", j3.reminderText, "20:30 提醒");
eq("override tasks (hide 刷浴室, add 補貓砂)", j3.tasks.map((x) => x.title), ["貓咪照護", "桌面與碗盤", "衣物與垃圾", "換寢具", "補貓砂"]);

const dec = monthScheduleRows(2026, 12, "2026-12-23", null);
eq("Dec schedule rows", dec.map((r) => r.date + " " + r.time + " " + r.summary), [
  "12/23（三） 16:30 每日＋吸地板",
  "12/24（四） 16:30 每日",
  "12/25–12/27 略過 小琉球旅遊",
  "12/28（一） 隔日 00:30 每日",
  "12/29（二） 隔日 00:30 每日＋吸地板",
  "12/30（三） 隔日 00:30 每日",
  "12/31（四） 隔日 00:30 每日＋吸地板",
]);
const jan = monthScheduleRows(2027, 1, "2026-12-23", null);
eq("Jan schedule row count", jan.length, 31);
eq("Jan first row", jan[0].date + " " + jan[0].time, "1/1（五） 16:30");
const janLater = monthScheduleRows(2027, 1, "2027-01-10", null);
eq("Jan from 1/10", janLater.length, 22);

const ms = monthStats(2026, 12, "2026-12-23", real);
console.log("monthStats Dec:", JSON.stringify(ms));

// PIN
eq("pin valid", isValidPin("0420"), true);
eq("pin invalid", isValidPin("04a0"), false);
const cfg = await createPinConfig("1234");
eq("pin stored hashed (no plaintext)", JSON.stringify(cfg).includes("1234"), false);
eq("verify correct", await verifyPin("1234", cfg), true);
eq("verify wrong", await verifyPin("1235", cfg), false);
const s = await issueSession(cfg);
eq("session valid", await isValidSession(s.token, s.config), true);
eq("session bogus", await isValidSession("deadbeef", s.config), false);
console.log(fails ? `FAILURES: ${fails}` : "ALL PASS");
