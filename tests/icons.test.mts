// Every chore icon in TASK_ICON_SRC must be unique (by path AND by image content) and exist in public/kirby/.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const root = "/workspace/housekeeping-netlify";
const src = fs.readFileSync(path.join(root, "src/HousekeepingApp.tsx"), "utf8");
let fails = 0;
function ok(name: string, cond: boolean, detail = "") {
  if (!cond) fails++;
  console.log(cond ? "PASS" : "FAIL", name, detail);
}

const m = src.match(/const TASK_ICON_SRC: Record<string, string> = \{([\s\S]*?)\n\};/);
ok("TASK_ICON_SRC found", !!m);
const entries: Array<[string, string]> = [];
for (const line of (m?.[1] ?? "").split("\n")) {
  const e = line.match(/^\s*"?([\w-]+)"?:\s*asset\("([^"]+)"\)/);
  if (e) entries.push([e[1], e[2]]);
}
console.log("entries:", entries.map(([k, v]) => k + "=" + path.basename(v)).join(", "));

const expected = ["cats", "dishes", "laundry-trash", "vacuum", "wash-clothes", "mop", "bathroom", "bedding", "litter-box-deep", "fridge-clean", "filters-appliances", "restock", "travel"];
for (const id of expected) ok("has entry " + id, entries.some(([k]) => k === id));

const byPath = new Map<string, string[]>();
const byHash = new Map<string, string[]>();
for (const [id, p] of entries) {
  byPath.set(p, [...(byPath.get(p) ?? []), id]);
  const file = path.join(root, "public", p);
  ok("file exists for " + id, fs.existsSync(file), p);
  if (fs.existsSync(file)) {
    const h = crypto.createHash("md5").update(fs.readFileSync(file)).digest("hex");
    byHash.set(h, [...(byHash.get(h) ?? []), id]);
  }
}
for (const [p, ids] of byPath) ok("unique path " + path.basename(p), ids.length === 1, ids.join(","));
for (const [h, ids] of byHash) ok("unique image content " + h.slice(0, 8), ids.length === 1, ids.join(","));
ok("at least 13 entries", entries.length >= 13, String(entries.length));

// The old shared icons must no longer be used by any task.
for (const old of ["nago-cat.png", "maxim-tomato.png", "cleaning-kirby.png"]) {
  ok("no task uses " + old, !entries.some(([, p]) => p.endsWith("/" + old)));
}
// The plan calendar grid uses the same map (no second icon map).
ok("no separate KIRBY_ICON_SRC map", !src.includes("KIRBY_ICON_SRC"));

console.log(fails ? fails + " FAILED" : "ALL PASS");
process.exit(fails ? 1 : 0);
