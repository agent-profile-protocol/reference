#!/usr/bin/env node
/**
 * APP CLI — stdio entrypoint.
 *
 * Connects: stdio (agent) → @agent-profile-protocol/reference's profiled
 * proxy → MCP target (the one upstream selected on the CLI or via
 * --upstream-json).
 *
 * Boot order:
 *   1. Parse CLI args (`--profile`, `--name`, `--version`, `--transport`, …).
 *   2. Resolve the upstream descriptor (CLI flags win over --upstream-json).
 *   3. Read the APP profile documents (parsing/validation happens here).
 *   4. Hand everything to `createProfiledProxy` from
 *      `@agent-profile-protocol/reference`, which resolves the effective
 *      overlay for this connection's identity and starts the passthrough.
 *
 * This CLI is intentionally thin: all profile/transform/processor/guardrail
 * logic lives in the SDK. This file only owns argument parsing and the stdio
 * console-redirection dance below.
 */

// MUST run before any other import: in stdio mode stdout is reserved for
// newline-delimited JSON-RPC frames. Redirect every console.* method to
// stderr so third-party code can't corrupt the protocol stream.
const _stdioConsole = globalThis.console;
_stdioConsole.log = (...args: unknown[]) => {
  process.stderr.write(`LOG: ${args.join(" ")}\n`);
};
_stdioConsole.error = (...args: unknown[]) => {
  process.stderr.write(`ERROR: ${args.join(" ")}\n`);
};
_stdioConsole.warn = (...args: unknown[]) => {
  process.stderr.write(`WARN: ${args.join(" ")}\n`);
};
_stdioConsole.info = (...args: unknown[]) => {
  process.stderr.write(`INFO: ${args.join(" ")}\n`);
};

import { createProfiledProxy, logger, readProfileDocuments, type ProxyTarget } from "@agent-profile-protocol/reference";

import { parseCliArgs, resolveUpstream } from "./upstream/cli.js";
import type { Upstream } from "./upstream/upstreamSchema.js";

function toProxyTarget(upstream: Upstream): ProxyTarget {
  if (upstream.type === "stdio") {
    return { type: "stdio", command: upstream.command, args: upstream.args, env: upstream.env };
  }
  return {
    type: upstream.type,
    url: upstream.url,
    headers: upstream.headers,
    mcpPath: upstream.mcpPath,
  };
}

function describeUpstream(u: Upstream): Record<string, unknown> {
  if (u.type === "stdio") {
    return { type: "stdio", command: u.command, args: u.args };
  }
  return { type: u.type, url: u.url };
}

async function main() {
  const cli = parseCliArgs(process.argv.slice(2));
  const upstream = await resolveUpstream(cli);
  if (!upstream) {
    throw new Error(
      "No upstream specified. Use `--transport stdio -- <command> [args]`, " +
        "`--transport (httpStream|sse) --url <url>`, " +
        "or `--upstream-json <path>` pointing at a single-entry JSON file.",
    );
  }

  // This CLI fronts exactly one connection. Its identity (name / version)
  // comes from the upstream's MCP `initialize` (serverInfo) — captured
  // in-band by the SDK's ProfileHook — with the CLI flags as overrides. The
  // profile is parsed up front; the matching overlay is resolved once
  // `initialize` reveals serverInfo.
  const { source: profileSource, documents } = await readProfileDocuments(cli.profilePath);

  logger.info("Starting app-proxy", {
    profile: profileSource,
    upstream: describeUpstream(upstream),
    override: { name: cli.connectionName, version: cli.connectionVersion },
    documents: documents.length,
  });

  const proxy = await createProfiledProxy({
    documents,
    profileSource,
    upstream: toProxyTarget(upstream),
    connectionOverride: { name: cli.connectionName, version: cli.connectionVersion },
  });

  logger.info("Proxy running on stdio");

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}; stopping`);
    try {
      await proxy.stop();
    } finally {
      process.exit(0);
    }
  };
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((err) => {
  logger.error("Fatal error during startup", { message: (err as Error)?.message });
  process.exit(1);
});
