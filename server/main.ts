// Starts Rootwork: loads .env, opens storage, serves the app on this computer only.

import { existsSync } from "node:fs";
import { createApp } from "./app.ts";
import { HOST, loadConfig } from "./config.ts";
import { Store } from "./store.ts";

if (existsSync(".env")) process.loadEnvFile(".env");
const cfg = loadConfig();
const store = new Store(cfg.dbPath);
const app = createApp(cfg, store);

app.listen(cfg.port, HOST, () => {
  const mode = cfg.mockModels ? "mock mode (sample replies, no model calls)"
    : cfg.openRouterKey ? `real model calls through OpenRouter (writer: ${cfg.writerModel}), cost logged to ${cfg.usageLogPath}`
    : "no model available: add OPENROUTER_API_KEY or set MOCK_MODELS=true in .env";
  console.log(`Rootwork running at http://${HOST}:${cfg.port}, ${mode}`);
});
