// Starts Rootwork: loads .env, opens storage, serves the app.

import { existsSync } from "node:fs";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { Store } from "./store.ts";

if (existsSync(".env")) process.loadEnvFile(".env");
const cfg = loadConfig();
const store = new Store(cfg.dbPath);
const app = createApp(cfg, store);

app.listen(cfg.port, cfg.host, () => {
  const mode = cfg.mockModels ? "mock mode (sample replies, no model calls)" : cfg.openRouterKey ? "OpenRouter key found (real calls come in step 2)" : "no model available: set MOCK_MODELS=true in .env";
  console.log(`Rootwork running at http://${cfg.host === "0.0.0.0" ? "localhost" : cfg.host}:${cfg.port}, ${mode}`);
});
