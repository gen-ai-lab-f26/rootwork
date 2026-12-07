// The one place the server answers a model request from the browser's ask(). In mock mode the reply comes from
// server/mock; otherwise it comes from OpenRouter, and every real call is logged with its tokens and cost.
// Either way the reply is model-style text that goes through parseModelJson.
// Two roles: the writer (everything), and the checker, which only gives a second, independent grade to short
// answers the writer's grader wasn't sure about. A checker call with any other prompt is refused.

import type { Config } from "./config.ts";
import { mockReply } from "./mock/index.ts";
import { callModel } from "./openrouter.ts";
import { courseOf, logUsage, taskOf } from "./usage.ts";

export type AskResult = { ok: true; json?: unknown; text?: string } | { ok: false; code: string };

// Models sometimes wrap JSON in ``` fences or add a sentence around it. Take the outermost JSON value.
export function parseModelJson(text: string): { ok: true; value: unknown } | { ok: false } {
  let t = String(text ?? "").trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1].trim();
  try { return { ok: true, value: JSON.parse(t) }; } catch {}
  const starts = [t.indexOf("{"), t.indexOf("[")].filter(i => i >= 0);
  if (!starts.length) return { ok: false };
  const start = Math.min(...starts);
  const end = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
  if (end <= start) return { ok: false };
  try { return { ok: true, value: JSON.parse(t.slice(start, end + 1)) }; } catch { return { ok: false }; }
}

const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>(resolve => {
  const t = setTimeout(resolve, ms);
  signal?.addEventListener("abort", () => { clearTimeout(t); resolve(); }, { once: true });
});

export async function handleAsk(cfg: Config, body: unknown, signal?: AbortSignal, learner: string | null = null): Promise<AskResult> {
  const b = (body && typeof body === "object" ? body : {}) as { prompt?: unknown; json?: unknown; course?: unknown; role?: unknown };
  if (typeof b.prompt !== "string" || !b.prompt.trim()) return { ok: false, code: "invalid_argument" };
  if (b.prompt.length > 200_000) return { ok: false, code: "prompt_too_large" };
  const wantJson = b.json !== false;
  const checker = b.role === "checker";
  if (checker && taskOf(b.prompt) !== "grade") return { ok: false, code: "invalid_argument" };

  let text: string;
  if (cfg.mockModels) {
    const reply = mockReply(b.prompt, checker ? "checker" : "writer");
    if (!reply.ok) return { ok: false, code: reply.code };
    const [lo, hi] = cfg.mockDelayMs;
    await sleep(lo + Math.random() * Math.max(0, hi - lo), signal);
    if (signal?.aborted) return { ok: false, code: "cancelled" };
    text = reply.text;
  } else {
    if (!cfg.openRouterKey) return { ok: false, code: "not_configured" };
    const started = Date.now();
    const model = checker ? cfg.checkerModel : cfg.writerModel;
    const out = await callModel(cfg, model, b.prompt, signal);
    const u = out.usage;
    logUsage(cfg.usageLogPath, {
      at: new Date(started).toISOString(), model, role: checker ? "checker" : "writer", task: checker ? "grade2" : taskOf(b.prompt), course: courseOf(b.course), learner,
      promptTokens: u?.promptTokens ?? null, completionTokens: u?.completionTokens ?? null, cost: u?.cost ?? null,
      ok: out.ok, code: out.ok ? null : out.code, finishReason: u?.finishReason ?? null, ms: Date.now() - started, generationId: u?.generationId ?? null
    });
    if (!out.ok) return { ok: false, code: out.code };
    text = out.text;
  }

  if (!wantJson) return { ok: true, text };
  const parsed = parseModelJson(text);
  return parsed.ok ? { ok: true, json: parsed.value } : { ok: false, code: "invalid_json" };
}
