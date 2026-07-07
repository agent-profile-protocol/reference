/**
 * `wrap.ts` — the public SDK entrypoint: wrap a single upstream MCP server
 * with an Agent Profile Protocol overlay (matching + transforms + processors
 * + credentials) and get back a running MCP passthrough.
 *
 * Internally this reuses `@civic/passthrough-mcp-server`'s
 * `createStdioPassthroughProxy`, but callers of this module never need to
 * import or know about that package (or `@modelcontextprotocol/sdk`'s client
 * transports) — `ProxyTarget` describes the upstream in plain data.
 */

import {
  createStdioPassthroughProxy,
  type StdioProxyConfig,
} from "@civic/passthrough-mcp-server";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

import type { GuardrailEvaluator } from "./guardrails/index.js";
import { notImplementedGuardrailEvaluator } from "./guardrails/index.js";
import { ProfileHook, type IdentityOverride } from "./profile/ProfileHook.js";
import type { ProfileDocument } from "./profile/schema.js";

/**
 * Description of the single upstream MCP server to front. Structurally
 * mirrors a Claude Code `.mcp.json` server entry (`type` discriminator with
 * `command`/`args`/`env` for stdio, `url`/`headers` for http/sse) without
 * requiring callers to depend on any civic package or the MCP SDK's
 * transport classes directly.
 */
export type ProxyTarget =
  | { type: "stdio"; command: string; args?: string[]; env?: Record<string, string> }
  | { type: "httpStream" | "sse"; url: string; headers?: Record<string, string>; mcpPath?: string };

export interface CreateProfiledProxyOptions {
  /** Parsed + validated profile documents — see `loadProfile`/`readProfileDocuments`. */
  documents: ProfileDocument[];
  /** Human-readable origin of the profile, used only for logging. */
  profileSource: string;
  /** The single upstream MCP server this proxy fronts. */
  upstream: ProxyTarget;
  /**
   * Override the connection identity that would otherwise be discovered from
   * the upstream's `initialize` handshake (`serverInfo.name` / `.version`).
   */
  connectionOverride?: IdentityOverride;
  /**
   * Evaluator used when a bound profile document declares `guardrails:`.
   * Defaults to a stub that fails loud — see `./guardrails`. Supply your own
   * once a native guardrail evaluation engine exists.
   */
  guardrailEvaluator?: GuardrailEvaluator;
}

export interface ProfiledProxy {
  /** Stop the underlying passthrough proxy and close both connections. */
  stop(): Promise<void>;
}

function buildTargetConfig(upstream: ProxyTarget): StdioProxyConfig["target"] {
  if (upstream.type === "stdio") {
    return {
      transportType: "custom",
      transportFactory: () =>
        new StdioClientTransport({
          command: upstream.command,
          args: upstream.args ?? [],
          env: upstream.env,
          // Upstream's diagnostics surface on our stderr.
          stderr: "inherit",
        }),
    };
  }
  return {
    transportType: upstream.type,
    url: upstream.url,
    ...(upstream.mcpPath ? { mcpPath: upstream.mcpPath } : {}),
  };
}

/**
 * Build and start a profiled MCP passthrough proxy over stdio.
 *
 * Resolves the effective overlay for `options.upstream`'s connection
 * (transforms → processors, with credentials logged and guardrails gated —
 * see `../guardrails`) and wires it into a single hook fronting the given
 * upstream. Guardrails are a deliberate gap: if any bound document declares
 * `guardrails:`, this throws synchronously (via the injected
 * `GuardrailEvaluator`, default: `notImplementedGuardrailEvaluator`) instead
 * of silently ignoring them.
 *
 * @example
 * ```ts
 * const { documents, source } = await readProfileDocuments("profile.yaml");
 * const proxy = await createProfiledProxy({
 *   documents,
 *   profileSource: source,
 *   upstream: { type: "stdio", command: "npx", args: ["-y", "@modelcontextprotocol/server-github"] },
 *   connectionOverride: { name: "github" },
 * });
 * // ... later
 * await proxy.stop();
 * ```
 */
export async function createProfiledProxy(options: CreateProfiledProxyOptions): Promise<ProfiledProxy> {
  const profileHook = new ProfileHook(
    options.documents,
    options.connectionOverride ?? {},
    options.profileSource,
    options.guardrailEvaluator ?? notImplementedGuardrailEvaluator,
  );

  const proxy = await createStdioPassthroughProxy({
    hooks: [profileHook],
    target: buildTargetConfig(options.upstream),
  });

  return {
    stop: () => proxy.stop(),
  };
}
