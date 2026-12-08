// Cost tracking: one JSON line per real model call in data/usage.jsonl, and totals per class for reporting
// the cost of a run (npm run cost). Lines never include the prompt, the reply or the key.

import { appendFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

export interface UsageLine {
  at: string;
  model: string;
  role?: "writer" | "checker"; // missing on lines logged before the checker came back
  task: string; // "grade2" is a second grading by the checker
  course: string | null;
  learner: string | null;
  promptTokens: number | null;
  completionTokens: number | null;
  cost: number | null;
  ok: boolean;
  code: string | null;
  finishReason: string | null;
  ms: number;
  generationId: string | null;
}

// Which step a prompt belongs to, from its fixed first line (the same openers server/mock uses, plus the rest).
const OPENERS: [string, string][] = [
  ["You are an expert curriculum designer", "map"],
  ["You are writing a diagnostic pre-test", "pretest1"],
  ["You are continuing an adaptive diagnostic pre-test", "pretest2"],
  ["You are grading short answers", "grade"],
  ["You are writing one section of a textbook", "module"],
  ["You are a tutor writing a fresh quiz", "quiz"],
  ["A learner asked for a second look", "recheck"],
  // The Roots page: sorting classes into the map of knowledge, and mapping one subject's fields.
  ["Place each class below into a shared map of knowledge", "roots"],
  ["You are mapping one broad subject", "roots"]
];

export function taskOf(prompt: string): string {
  const head = prompt.trimStart();
  return OPENERS.find(([o]) => head.startsWith(o))?.[1] ?? "other";
}

// Course ids are made by the page's uid("c"): "c" + base-36 time + random letters.
const COURSE_ID = /^c[0-9a-z]{6,30}$/;
export const courseOf = (v: unknown) => (typeof v === "string" && COURSE_ID.test(v) ? v : null);

export function logUsage(path: string, line: UsageLine): void {
  try {
    mkdirSync(dirname(path), { recursive: true });
    appendFileSync(path, JSON.stringify(line) + "\n");
  } catch (e) {
    console.error("Couldn't write the usage log:", e instanceof Error ? e.message : "unknown error");
  }
}

export interface Totals { calls: number; failed: number; promptTokens: number; completionTokens: number; cost: number; missingCost: number }
export interface CourseTotals extends Totals { course: string; byTask: Record<string, Totals> }

const empty = (): Totals => ({ calls: 0, failed: 0, promptTokens: 0, completionTokens: 0, cost: 0, missingCost: 0 });
function add(t: Totals, l: UsageLine) {
  t.calls++;
  if (!l.ok) t.failed++;
  t.promptTokens += l.promptTokens ?? 0;
  t.completionTokens += l.completionTokens ?? 0;
  if (l.cost == null) t.missingCost++; else t.cost += l.cost;
}

// Totals per class (calls without a class are grouped under "(no class)"), most expensive first.
export function totalsByCourse(lines: UsageLine[]): CourseTotals[] {
  const map = new Map<string, CourseTotals>();
  for (const l of lines) {
    const key = l.course ?? "(no class)";
    if (!map.has(key)) map.set(key, { course: key, ...empty(), byTask: {} });
    const c = map.get(key)!;
    add(c, l);
    add((c.byTask[l.task] ||= empty()), l);
  }
  return [...map.values()].sort((a, b) => b.cost - a.cost);
}

export function parseLines(text: string): UsageLine[] {
  return text.split("\n").filter(s => s.trim()).flatMap(s => { try { return [JSON.parse(s) as UsageLine]; } catch { return []; } });
}
