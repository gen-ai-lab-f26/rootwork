// npm run cost: totals the model cost per class from data/usage.jsonl, with a breakdown by step.
// Pass a class id to see only that class: npm run cost -- c<id>

import { existsSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { loadConfig } from "./config.ts";
import { parseLines, totalsByCourse, type Totals } from "./usage.ts";

if (existsSync(".env")) process.loadEnvFile(".env");
const cfg = loadConfig();
const only = process.argv[2];

if (!existsSync(cfg.usageLogPath)) {
  console.log(`No usage log yet (${cfg.usageLogPath}). It's written once real model calls run with MOCK_MODELS=false.`);
  process.exit(0);
}

const lines = parseLines(readFileSync(cfg.usageLogPath, "utf8"));
const rows = totalsByCourse(lines).filter(r => !only || r.course === only);

let titleOf = (_id: string): string | null => null;
if (existsSync(cfg.dbPath)) {
  const db = new DatabaseSync(cfg.dbPath, { readOnly: true });
  const q = db.prepare("SELECT data FROM docs WHERE collection = 'courses' AND id = ? LIMIT 1");
  titleOf = id => { try { const r = q.get(id) as { data: string } | undefined; return r ? JSON.parse(r.data).title ?? null : null; } catch { return null; } };
}

const usd = (n: number) => "$" + n.toFixed(4);
const line = (label: string, t: Totals) =>
  `${label.padEnd(12)} ${String(t.calls).padStart(4)} calls${t.failed ? ` (${t.failed} failed)` : ""}  ${String(t.promptTokens).padStart(7)} in  ${String(t.completionTokens).padStart(7)} out  ${usd(t.cost)}${t.missingCost ? `  (${t.missingCost} without a cost)` : ""}`;

if (!rows.length) { console.log(only ? `No calls logged for ${only}.` : "The usage log is empty."); process.exit(0); }

const ORDER = ["map", "pretest1", "pretest2", "grade", "grade2", "module", "quiz", "recheck", "roots", "other"];
for (const r of rows) {
  const title = r.course.startsWith("c") ? titleOf(r.course) : null;
  console.log(`\n${title ? `${title} (${r.course})` : r.course}`);
  for (const task of Object.keys(r.byTask).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b))) console.log("  " + line(task, r.byTask[task]));
  console.log("  " + line("total", r));
}
if (rows.length > 1) {
  const all = rows.reduce((t, r) => ({ calls: t.calls + r.calls, failed: t.failed + r.failed, promptTokens: t.promptTokens + r.promptTokens, completionTokens: t.completionTokens + r.completionTokens, cost: t.cost + r.cost, missingCost: t.missingCost + r.missingCost }), { calls: 0, failed: 0, promptTokens: 0, completionTokens: 0, cost: 0, missingCost: 0 });
  console.log("\n" + line("All classes", all));
}
