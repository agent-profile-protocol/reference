/**
 * Minimal stderr logger.
 *
 * In stdio mode the MCP transport owns stdout — anything written there
 * must be a valid JSON-RPC frame. All diagnostics go to stderr.
 */

type Level = "debug" | "info" | "warn" | "error";

const LEVELS: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };

const envLevel = (process.env.LOG_LEVEL ?? "info").toLowerCase() as Level;
const threshold = LEVELS[envLevel] ?? LEVELS.info;

function emit(level: Level, msg: string, extra?: unknown) {
  if (LEVELS[level] < threshold) return;
  const line = extra === undefined ? `[${level}] ${msg}` : `[${level}] ${msg} ${JSON.stringify(extra)}`;
  process.stderr.write(`${line}\n`);
}

export const logger = {
  debug: (msg: string, extra?: unknown) => emit("debug", msg, extra),
  info: (msg: string, extra?: unknown) => emit("info", msg, extra),
  warn: (msg: string, extra?: unknown) => emit("warn", msg, extra),
  error: (msg: string, extra?: unknown) => emit("error", msg, extra),
};
