import { resolveDayPlan, monthScheduleRows } from "/workspace/housekeeping-netlify/src/lib/schedule";
import { planGridCell } from "/workspace/housekeeping-netlify/src/lib/planGrid";
import { eachDateKey } from "/workspace/housekeeping-netlify/src/lib/dates";
import type { ScheduleOverrides } from "/workspace/housekeeping-netlify/src/lib/types";

let fails = 0;
function eq(name: string, got: unknown, exp: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(exp);
  if (!ok) fails++;
  console.log(ok ? "PASS" : "FAIL", name, "got", JSON.stringify(got), "expected", JSON.stringify(exp));
}
const none: ScheduleOverrides = { days: {}, updatedAt: null };
const ids = (d: string) => resolveDayPlan(d, none)!.tasks.map((t) => t.id);
const rem = (d: string) => resolveDayPlan(d, none)!.reminderText;
const D = ["cats", "dishes", "laundry-trash"];

eq("12/24 reminder", rem("2026-12-24"), "16:30 提醒");
for (const d of ["2026-12-25", "2026-12-26", "2026-12-27"]) eq(d + " travel", resolveDayPlan(d, none)!.travelNote, "小琉球旅遊日，今天不排家事，好好放鬆。");
for (const d of ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31"]) eq(d + " evening reminder", rem(d), "隔日 00:30 提醒");

const thirteen = ["01","02","03","09","10","16","17","23","24","30","31"].map((x) => "2027-01-" + x);
const jan = eachDateKey("2027-01-01", "2027-01-31");
for (const d of jan) eq(d + " reminder", rem(d), thirteen.includes(d) ? "13:00 提醒" : "16:30 提醒");

eq("1/1 tasks daily only (no weekly, odd day)", ids("2027-01-01"), D);
for (const d of ["02","09","16","23","30"]) {
  const k = "2027-01-" + d;
  const exp = Number(d) % 2 === 0 ? [...D, "vacuum", "wash-clothes", "mop"] : [...D, "wash-clothes", "mop"];
  if (d === "09") exp.push("litter-box-deep", "fridge-clean");
  eq(k + " Saturday tasks", ids(k), exp);
}
for (const d of ["03","10","17","24","31"]) {
  const k = "2027-01-" + d;
  const exp = Number(d) % 2 === 0 ? [...D, "vacuum"] : [...D];
  if (["03","17","31"].includes(d)) exp.push("bathroom");
  if (d === "24") exp.push("bedding");
  if (d === "10") exp.push("filters-appliances", "restock");
  eq(k + " Sunday tasks", ids(k), exp);
}
for (const d of jan) {
  const n = Number(d.slice(-2));
  if ([1,2,3,9,10,16,17,23,24,30,31].includes(n)) continue;
  eq(d + " weekday tasks", ids(d), n % 2 === 0 ? [...D, "vacuum"] : D);
}
for (const d of jan) {
  const diff = Math.round((Date.UTC(2027, 0, Number(d.slice(-2))) - Date.UTC(2026, 11, 17)) / 86400000);
  eq(d + " vacuum parity", ids(d).includes("vacuum"), diff % 2 === 0);
}

eq("plan 1/9 icons", planGridCell("2027-01-09", none).icons, ["wash-clothes", "mop", "litter-box-deep", "fridge-clean"]);
eq("plan 1/10 icons", planGridCell("2027-01-10", none).icons, ["vacuum", "filters-appliances", "restock"]);

const t9 = resolveDayPlan("2027-01-09", none)!.tasks.find((t) => t.id === "litter-box-deep")!;
eq("litter steps", t9.steps, "倒掉舊砂・溫水加中性清潔劑刷洗盆與砂鏟・擦乾換新砂");
const t10 = resolveDayPlan("2027-01-10", none)!.tasks.find((t) => t.id === "restock")!;
eq("restock steps", t10.steps, "衛生紙・洗衣精・柔軟精・濕紙巾・垃圾袋・貓砂・飼料");

const shiftRe = /(^|[^A-Za-z])(NC|OC|[DWEF]\d*)([^A-Za-z0-9]|$)/;
const texts: string[] = [];
for (const d of eachDateKey("2026-12-17", "2027-02-28")) {
  const p = resolveDayPlan(d, none)!;
  texts.push(p.reminderText, p.travelNote ?? "", ...p.tasks.flatMap((t) => [t.title, t.steps, t.tag]));
  texts.push(planGridCell(d, none).label);
}
for (const [y, m] of [[2026, 12], [2027, 1], [2027, 2]] as const) {
  for (const r of monthScheduleRows(y, m, "2026-12-23", none)) texts.push(r.date, r.time, r.summary);
}
eq("no shift codes in plan text", texts.filter((t) => shiftRe.test(t)), []);
const janRows = monthScheduleRows(2027, 1, "2026-12-23", none);
eq("Jan rows count", janRows.length, 31);
eq("Jan 1 row", janRows[0].date + " " + janRows[0].time + " " + janRows[0].summary, "1/1（五） 13:00 每日");
eq("Jan 9 row", janRows[8].time + " " + janRows[8].summary, "13:00 每日＋洗衣服、全室拖地、貓砂盆大洗、冰箱整理");
eq("plan 1/24 icons", planGridCell("2027-01-24", none).icons, ["vacuum", "bedding"]);
eq("plan 1/3 icons", planGridCell("2027-01-03", none).icons, ["bathroom"]);
eq("plan 1/17 icons", planGridCell("2027-01-17", none).icons, ["bathroom"]);
eq("plan 1/31 icons", planGridCell("2027-01-31", none).icons, ["bathroom"]);
eq("bathroom tag", resolveDayPlan("2027-01-03", none)!.tasks.find((t) => t.id === "bathroom")!.tag, "每 2 週");
eq("bedding tag", resolveDayPlan("2027-01-24", none)!.tasks.find((t) => t.id === "bedding")!.tag, "每月");
eq("feb 14 bathroom", ids("2027-02-14").includes("bathroom"), true);
eq("feb 7 no bathroom", ids("2027-02-07").includes("bathroom"), false);
eq("feb 21 bedding", ids("2027-02-21").includes("bedding"), true);
eq("Jan bedding only on 1/24", jan.filter((d) => ids(d).includes("bedding")), ["2027-01-24"]);
eq("Jan bathroom only on 1/3, 1/17, 1/31", jan.filter((d) => ids(d).includes("bathroom")), ["2027-01-03", "2027-01-17", "2027-01-31"]);
eq("Dec 20 unchanged", ids("2026-12-20"), ["cats", "dishes", "laundry-trash", "bathroom", "bedding"]);
console.log(fails ? "FAILURES: " + fails : "ALL PASS");


{
  const dec = eachDateKey("2026-12-17", "2026-12-31");
  eq("Dec bathroom/bedding only on 12/20", dec.filter((d) => ids(d).includes("bathroom") || ids(d).includes("bedding")), ["2026-12-20"]);
  eq("Dec 20 bathroom tag", resolveDayPlan("2026-12-20", none)!.tasks.find((t) => t.id === "bathroom")!.tag, "每 2 週");
  eq("Dec 20 bedding tag", resolveDayPlan("2026-12-20", none)!.tasks.find((t) => t.id === "bedding")!.tag, "每月");
  eq("Dec daily titles", dec.filter((d) => !resolveDayPlan(d, none)!.travelNote).every((d) => { const t = resolveDayPlan(d, none)!.tasks; return t.some((x) => x.id === "dishes" && x.title === "整理桌面") && t.some((x) => x.id === "laundry-trash" && x.title === "垃圾"); }), true);
}
