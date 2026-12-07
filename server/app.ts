// Express app: serves the ported front end from web/ and a small JSON API on the same origin.

import { fileURLToPath } from "node:url";
import express, { type NextFunction, type Request, type Response } from "express";
import { handleAsk } from "./ask.ts";
import type { Config } from "./config.ts";
import { PathError, Store } from "./store.ts";

const WEB_DIR = fileURLToPath(new URL("../web/", import.meta.url));
const LEARNER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function learnerOf(req: Request, res: Response): string | null {
  const id = req.get("x-learner-id") || "";
  if (!LEARNER_ID.test(id)) { res.status(400).json({ error: { code: "invalid_argument" } }); return null; }
  return id.toLowerCase();
}

export function createApp(cfg: Config, store: Store) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", (_req, res) => { res.json({ ok: true, mock: cfg.mockModels }); });

  app.get("/api/doc", (req, res) => {
    const learner = learnerOf(req, res); if (!learner) return;
    const doc = store.get(learner, String(req.query.path ?? ""));
    res.json(doc ? { exists: true, data: doc.data } : { exists: false });
  });
  app.put("/api/doc", (req, res) => {
    const learner = learnerOf(req, res); if (!learner) return;
    store.set(learner, String(req.query.path ?? ""), req.body?.data);
    res.json({ ok: true });
  });
  app.delete("/api/doc", (req, res) => {
    const learner = learnerOf(req, res); if (!learner) return;
    store.delete(learner, String(req.query.path ?? ""));
    res.json({ ok: true });
  });
  app.get("/api/collection", (req, res) => {
    const learner = learnerOf(req, res); if (!learner) return;
    res.json({ docs: store.list(learner, String(req.query.path ?? "")) });
  });

  app.post("/api/ask", async (req, res) => {
    const ctl = new AbortController();
    res.on("close", () => { if (!res.writableFinished) ctl.abort(); });
    const id = req.get("x-learner-id") || "";
    const out = await handleAsk(cfg, req.body, ctl.signal, LEARNER_ID.test(id) ? id.toLowerCase() : null);
    if (ctl.signal.aborted) return;
    if (out.ok) res.json(out.json !== undefined ? { json: out.json } : { text: out.text });
    else res.status(out.code === "invalid_argument" || out.code === "prompt_too_large" ? 400 : 502).json({ error: { code: out.code } });
  });

  app.use("/api", (_req, res) => { res.status(404).json({ error: { code: "not_found" } }); });
  app.use(express.static(WEB_DIR));

  // Errors go back as a code only, never a stack trace or config value.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof PathError) { res.status(400).json({ error: { code: err.code } }); return; }
    const status = (err as { status?: number })?.status;
    if (status === 413) { res.status(413).json({ error: { code: "quota_exceeded" } }); return; }
    if (status === 400) { res.status(400).json({ error: { code: "invalid_argument" } }); return; }
    console.error("Request failed:", err instanceof Error ? err.message : "unknown error");
    res.status(500).json({ error: { code: "unavailable" } });
  });

  return app;
}
