/**
 * CLI argument parsing for the proxy.
 *
 * The grammar mirrors `claude mcp add`:
 *
 *   app-proxy [--profile <path>]           # the APP profile file (YAML stream)
 *             [--name <connection-name>]   # OVERRIDE the upstream's reported serverInfo.name
 *             [--version <version>]        # OVERRIDE the upstream's reported serverInfo.version
 *             [--upstream-json <path>]
 *
 * By default the connection's name + version come from the upstream's MCP
 * `initialize` handshake (serverInfo). `--name` / `--version` override them.
 * An MCP version is an opaque string (the server's own scheme), NOT required
 * to be SemVer — `matches.version` in a profile is a SemVer *range* tested
 * against it.
 *             [--transport stdio|httpStream|sse]
 *             [--url <url>]               # httpStream / sse
 *             [--env KEY=VAL]...          # stdio: spawned env
 *             [--header KEY:VAL]...       # http: extra request headers
 *             [-- <command> <args>...]    # stdio: spawned executable
 *
 * `--config` is accepted as a back-compat alias for `--profile`.
 *
 * Resolution order:
 *   1. If `--transport` is supplied: build the upstream entirely from CLI flags.
 *   2. Otherwise, if `--upstream-json` is supplied: read the JSON file.
 *   3. Otherwise: no upstream → error at startup.
 */

import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import {
  type Upstream,
  UpstreamSchema,
  expandUpstream,
} from "./upstreamSchema.js";

export interface CliArgs {
  /** Path to the APP profile file (multi-document YAML stream). */
  profilePath?: string;
  /** Override for the upstream's reported `serverInfo.name` (matched against `matches.name`). */
  connectionName?: string;
  /** Override for the upstream's reported `serverInfo.version` (opaque string; not required to be SemVer). */
  connectionVersion?: string;
  upstreamJsonPath?: string;
  transport?: "stdio" | "httpStream" | "sse";
  url?: string;
  env: Record<string, string>;
  headers: Record<string, string>;
  /** `command` is the first token after `--`. */
  command?: string;
  /** Everything after `command` (also after `--`). */
  commandArgs: string[];
}

export function parseCliArgs(argv: string[]): CliArgs {
  const out: CliArgs = { env: {}, headers: {}, commandArgs: [] };

  const dashIdx = argv.indexOf("--");
  const flags = dashIdx === -1 ? argv : argv.slice(0, dashIdx);
  const positional = dashIdx === -1 ? [] : argv.slice(dashIdx + 1);

  for (let i = 0; i < flags.length; i++) {
    const a = flags[i];
    if (!a) continue;
    const take = (flag: string): string | undefined => {
      if (a === flag && flags[i + 1] !== undefined) return flags[++i];
      if (a.startsWith(`${flag}=`)) return a.slice(flag.length + 1);
      return undefined;
    };

    const profile = take("--profile") ?? take("--config");
    if (profile !== undefined) { out.profilePath = profile; continue; }

    const connName = take("--name");
    if (connName !== undefined) { out.connectionName = connName; continue; }

    const connVersion = take("--version");
    if (connVersion !== undefined) { out.connectionVersion = connVersion; continue; }

    const upstreamJson = take("--upstream-json");
    if (upstreamJson !== undefined) { out.upstreamJsonPath = upstreamJson; continue; }

    const transport = take("--transport");
    if (transport !== undefined) {
      if (transport !== "stdio" && transport !== "httpStream" && transport !== "sse") {
        throw new Error(`--transport must be one of: stdio, httpStream, sse (got '${transport}')`);
      }
      out.transport = transport;
      continue;
    }

    const url = take("--url");
    if (url !== undefined) { out.url = url; continue; }

    const env = take("--env");
    if (env !== undefined) {
      const eq = env.indexOf("=");
      if (eq === -1) throw new Error(`--env expects KEY=VAL (got '${env}')`);
      out.env[env.slice(0, eq)] = env.slice(eq + 1);
      continue;
    }

    const header = take("--header");
    if (header !== undefined) {
      const colon = header.indexOf(":");
      if (colon === -1) throw new Error(`--header expects KEY:VAL (got '${header}')`);
      out.headers[header.slice(0, colon).trim()] = header.slice(colon + 1).trim();
      continue;
    }
  }

  if (positional.length > 0) {
    out.command = positional[0];
    out.commandArgs = positional.slice(1);
  }
  return out;
}

/**
 * Resolve the upstream descriptor from CLI args, applying ${VAR} substitution.
 *
 * Returns `null` when no upstream was specified (caller decides whether
 * to error or use a default).
 */
export async function resolveUpstream(
  cli: CliArgs,
  env: NodeJS.ProcessEnv = process.env,
): Promise<Upstream | null> {
  if (cli.transport) {
    if (cli.transport === "stdio") {
      if (!cli.command) {
        throw new Error("--transport stdio requires '-- <command> [args...]'");
      }
      return expandUpstream(
        {
          type: "stdio",
          command: cli.command,
          args: cli.commandArgs,
          env: Object.keys(cli.env).length > 0 ? cli.env : undefined,
        },
        env,
      );
    }
    if (!cli.url) {
      throw new Error(`--transport ${cli.transport} requires --url <url>`);
    }
    return expandUpstream(
      {
        type: cli.transport,
        url: cli.url,
        headers: Object.keys(cli.headers).length > 0 ? cli.headers : undefined,
      },
      env,
    );
  }

  if (cli.upstreamJsonPath) {
    const path = resolve(cli.upstreamJsonPath);
    const raw = await readFile(path, "utf8");
    const parsed = UpstreamSchema.parse(JSON.parse(raw));
    return expandUpstream(parsed, env);
  }

  return null;
}

/** Re-export for callers wanting the underlying validator without the loader. */
export const UpstreamJsonSchema = UpstreamSchema;
