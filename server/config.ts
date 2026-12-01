// Settings come from the environment (.env is loaded in main.ts). The API key is read here and only used
// on the server: it is never sent to the browser and never logged.

export interface Config {
  mockModels: boolean;
  openRouterKey: string;
  writerModel: string;
  checkerModel: string;
  port: number;
  host: string;
  dbPath: string;
  mockDelayMs: [number, number];
}

const PLACEHOLDER_KEY = "sk-or-v1-replace-with-your-key";

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const key = (env.OPENROUTER_API_KEY || "").trim();
  return {
    mockModels: /^(1|true|yes)$/i.test((env.MOCK_MODELS || "").trim()),
    openRouterKey: key === PLACEHOLDER_KEY ? "" : key,
    writerModel: env.WRITER_MODEL || "anthropic/claude-opus-5.5",
    checkerModel: env.CHECKER_MODEL || "google/gemini-3.1-pro-preview",
    port: Number(env.PORT) || 3000,
    host: env.HOST || "127.0.0.1",
    dbPath: env.DB_PATH || "data/rootwork.db",
    mockDelayMs: [600, 1200]
  };
}
