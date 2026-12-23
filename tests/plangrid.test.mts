import { monthGridCells, monthRestPeriods, planGridCell } from "/workspace/housekeeping-netlify/src/lib/planGrid";
import type { ScheduleOverrides } from "/workspace/housekeeping-netlify/src/lib/types";
let fails = 0;
function eq(name: string, got: unknown, exp: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(exp);
  if (!ok) fails++;
  console.log(ok ? "PASS" : "FAIL", name, "got", JSON.stringify(got), "expected", JSON.stringify(exp));
}
const none: ScheduleOverrides = { days: {}, updatedAt: null };
eq("jan 2027 grid length (5 lead + 31)", monthGridCells(2027, 1, none).length, 36);
eq("jan 2 sat extras", planGridCell("2027-01-02", none).icons, ["vacuum", "wash-clothes", "mop"]);
eq("jan 3 sun extras", planGridCell("2027-01-03", none).icons, ["bathroom", "bedding"]);
eq("jan 1 daily only", planGridCell("2027-01-01", none).icons, []);
eq("jan 17 sun extras (bedding biweekly)", planGridCell("2027-01-17", none).icons, ["bathroom", "bedding"]);
eq("jan 10 sun no bedding", planGridCell("2027-01-10", none).icons, ["vacuum", "bathroom"]);
eq("dec 25 travel", planGridCell("2026-12-25", none).icons, ["travel"]);
eq("dec 10 before start", planGridCell("2026-12-10", none).beforeStart, true);
eq("dec travel period", monthRestPeriods(2026, 12, none), ["12/25–12/27 小琉球旅遊"]);
eq("jan no rest period", monthRestPeriods(2027, 1, none), []);
const custom: ScheduleOverrides = { days: {
  "2027-01-05": { addedTasks: [{ id: "custom-1", title: "澆花" }] },
  "2027-01-12": { isRestDay: true, restLabel: "休" },
  "2027-01-13": { isRestDay: true, restLabel: "休", restNote: "回高雄" },
} };
eq("custom task icon", planGridCell("2027-01-05", custom).icons, ["custom"]);
eq("user rest day", planGridCell("2027-01-12", custom).icons, ["rest"]);
eq("jan rest periods", monthRestPeriods(2027, 1, custom), ["1/12 放假", "1/13 回高雄"]);
const untravel: ScheduleOverrides = { days: { "2026-12-26": { isRestDay: false } } };
eq("travel cancelled by override", planGridCell("2026-12-26", untravel).rest, false);
console.log(fails ? `FAILURES: ${fails}` : "ALL PASS");
