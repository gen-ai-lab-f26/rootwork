// Settings come from the environment (.env is loaded in main.ts). The API key is read here and only used
// on the server: it is never sent to the browser and never logged.

export interface Config {
  mockModels: boolean;
  openRouterKey: string;
  writerModel: string;
  checkerModel: string;
  port: number;
  dbPath: string;
  mockDelayMs: [number, number];
  // Not read from the environment: fixed here, and only changed by tests.
  openRouterUrl: string;
  usageLogPath: string;
}

// The server only ever listens on this computer. Testers use my laptop, so nothing else needs to reach it.
export const HOST = "127.0.0.1";

const PLACEHOLDER_KEY = "sk-or-v1-replace-with-your-key";

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const key = (env.OPENROUTER_API_KEY || "").trim();
  return {
    mockModels: /^(1|true|yes)$/i.test((env.MOCK_MODELS || "").trim()),
    openRouterKey: key === PLACEHOLDER_KEY ? "" : key,
    writerModel: env.WRITER_MODEL || "anthropic/claude-opus-5.5",
    checkerModel: env.CHECKER_MODEL || "google/gemini-3.1-pro-preview",
    port: Number(env.PORT) || 3000,
    dbPath: env.DB_PATH || "data/rootwork.db",
    mockDelayMs: [600, 1200],
    openRouterUrl: "https://openrouter.ai/api/v1/chat/completions",
    usageLogPath: "data/usage.jsonl"
  };
}
