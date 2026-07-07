/**
 * Upstream MCP server description.
 *
 * This CLI fronts exactly one upstream. The shape mirrors Claude Code's
 * per-server `.mcp.json` entry — `type` discriminator with `command`/`args`/`env`
 * for stdio, `url`/`headers` for http/sse — so existing tooling formats are
 * familiar. A single entry's JSON can be loaded via `--upstream-json <path>`;
 * CLI flags (`--transport ...`) are the preferred form and override any file.
 *
 * String values support `${VAR}` and `${VAR:-default}` substitution from
 * `process.env`, matching Claude Code's documented behavior.
 */

import { z } from "zod";

export const StdioUpstreamSchema = z.object({
  type: z.literal("stdio"),
  command: z.string().min(1),
  args: z.array(z.string()).default([]),
  env: z.record(z.string(), z.string()).optional(),
});
export type StdioUpstream = z.infer<typeof StdioUpstreamSchema>;

export const HttpUpstreamSchema = z.object({
  type: z.union([z.literal("httpStream"), z.literal("sse")]),
  url: z.string().url(),
  headers: z.record(z.string(), z.string()).optional(),
  /** Optional MCP path override (httpStream only). */
  mcpPath: z.string().optional(),
});
export type HttpUpstream = z.infer<typeof HttpUpstreamSchema>;

export const UpstreamSchema = z.discriminatedUnion("type", [
  StdioUpstreamSchema,
  HttpUpstreamSchema,
]);
export type Upstream = z.infer<typeof UpstreamSchema>;

/**
 * Expand `${VAR}` and `${VAR:-default}` references using the given env.
 * Matches Claude Code's documented substitution form.
 *
 * Defaults to `process.env`. Tests can inject a fixed env for determinism.
 */
export function expandEnv(s: string, env: NodeJS.ProcessEnv = process.env): string {
  return s.replace(
    /\$\{([A-Za-z_][A-Za-z0-9_]*)(?::-([^}]*))?\}/g,
    (_, name: string, dflt?: string) => {
      const v = env[name];
      if (v !== undefined) return v;
      return dflt ?? "";
    },
  );
}

function expandValues(
  obj: Record<string, string> | undefined,
  env: NodeJS.ProcessEnv,
): Record<string, string> | undefined {
  if (!obj) return undefined;
  return Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, expandEnv(v, env)]));
}

/** Apply ${VAR} substitution across every string in an upstream descriptor. */
export function expandUpstream(
  u: Upstream,
  env: NodeJS.ProcessEnv = process.env,
): Upstream {
  if (u.type === "stdio") {
    return {
      type: "stdio",
      command: expandEnv(u.command, env),
      args: u.args.map((a) => expandEnv(a, env)),
      env: expandValues(u.env, env),
    };
  }
  return {
    type: u.type,
    url: expandEnv(u.url, env),
    headers: expandValues(u.headers, env),
    mcpPath: u.mcpPath ? expandEnv(u.mcpPath, env) : undefined,
  };
}
