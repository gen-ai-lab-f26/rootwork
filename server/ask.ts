// The one place the server answers a model request from the browser's ask(). In mock mode the reply comes from
// server/mock; real OpenRouter calls arrive in step 2. Either way the reply is model-style text that goes
// through parseModelJson, so mock replies are checked the same way real ones will be.

import type { Config } from "./config.ts";
import { mockReply } from "./mock/index.ts";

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

export async function handleAsk(cfg: Config, body: unknown, signal?: AbortSignal): Promise<AskResult> {
  const b = (body && typeof body === "object" ? body : {}) as { prompt?: unknown; json?: unknown };
  if (typeof b.prompt !== "string" || !b.prompt.trim()) return { ok: false, code: "invalid_argument" };
  if (b.prompt.length > 200_000) return { ok: false, code: "prompt_too_large" };
  const wantJson = b.json !== false;

  let text: string;
  if (cfg.mockModels) {
    const reply = mockReply(b.prompt);
    if (!reply.ok) return { ok: false, code: reply.code };
    const [lo, hi] = cfg.mockDelayMs;
    await sleep(lo + Math.random() * Math.max(0, hi - lo), signal);
    if (signal?.aborted) return { ok: false, code: "cancelled" };
    text = reply.text;
  } else {
    // Step 2 adds the OpenRouter call here. Until then, without mock mode there is nothing to answer with.
    return { ok: false, code: "not_configured" };
  }

  if (!wantJson) return { ok: true, text };
  const parsed = parseModelJson(text);
  return parsed.ok ? { ok: true, json: parsed.value } : { ok: false, code: "invalid_json" };
}
