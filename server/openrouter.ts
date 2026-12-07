// Real model calls: one prompt in, one reply out, through OpenRouter's chat completions API.
// The key is only put in the Authorization header. It never goes into a result, an error or a log line.

import type { Config } from "./config.ts";

export interface Usage {
  promptTokens: number | null;
  completionTokens: number | null;
  cost: number | null; // USD, as OpenRouter reports it
  generationId: string | null;
  finishReason: string | null;
}

export type CallResult =
  | { ok: true; text: string; usage: Usage }
  | { ok: false; code: string; usage: Usage | null };

const TIMEOUT_MS = 4 * 60_000;
const MAX_TOKENS = 16_000;

const num = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : null);

function readUsage(body: any): Usage {
  const u = body?.usage || {};
  return {
    promptTokens: num(u.prompt_tokens),
    completionTokens: num(u.completion_tokens),
    cost: num(u.cost),
    generationId: typeof body?.id === "string" ? body.id : null,
    finishReason: typeof body?.choices?.[0]?.finish_reason === "string" ? body.choices[0].finish_reason : null
  };
}

// HTTP status from OpenRouter → the error codes the page already explains (sampleMsg in web/index.html).
function codeFor(status: number, message: string): string {
  if (status === 429) return "rate_limited";
  if (status === 401 || status === 403) return "not_configured";
  if (status === 402) return "out_of_credit";
  if (status === 400 && /context|too long|too large|maximum.*tokens/i.test(message)) return "prompt_too_large";
  return "unavailable";
}

// model is cfg.writerModel, or cfg.checkerModel for a second grading (see server/ask.ts).
export async function callModel(cfg: Config, model: string, prompt: string, signal?: AbortSignal): Promise<CallResult> {
  if (!cfg.openRouterKey) return { ok: false, code: "not_configured", usage: null };
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(cfg.openRouterUrl, {
      method: "POST",
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.openRouterKey}`, "X-Title": "Rootwork" },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: prompt }],
        max_tokens: MAX_TOKENS,
        usage: { include: true } // ask OpenRouter to put tokens and cost in the reply
      })
    });
  } catch {
    return { ok: false, code: signal?.aborted ? "cancelled" : "unavailable", usage: null };
  }

  let body: any = null;
  try { body = await res.json(); } catch {}
  const usage = body ? readUsage(body) : null;
  if (!res.ok) return { ok: false, code: codeFor(res.status, String(body?.error?.message || "")), usage };
  if (body?.error) return { ok: false, code: codeFor(Number(body.error.code) || 500, String(body.error.message || "")), usage };

  const text = body?.choices?.[0]?.message?.content;
  if (typeof text !== "string" || !text.trim()) return { ok: false, code: "unavailable", usage };
  return { ok: true, text, usage: usage! };
}
