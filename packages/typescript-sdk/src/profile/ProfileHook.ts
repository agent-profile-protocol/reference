/**
 * ProfileHook — the single hook the passthrough runs. It owns the parsed
 * profile and orchestrates the overlay's layers itself.
 *
 * Why one orchestrator instead of one hook per transform/processor/guardrail:
 * the connection's identity (`name` / `version`) comes from the upstream's MCP
 * `initialize` handshake (`serverInfo`), which only arrives once the proxy is
 * already running. `processInitializeResult` intercepts that response, binds
 * the matching documents, and finalises the overlay. Because `initialize`
 * always precedes any `tools/list` / `tools/call`, the overlay is ready before
 * any tool traffic.
 *
 * Before `initialize` we can still bind the documents that don't depend on the
 * discovered identity: global documents (no `matches`) and — when a `name` /
 * `version` override is supplied — identity-specific ones too. Overrides take
 * precedence over `serverInfo`.
 *
 * Orchestrating the layers here (rather than relying on the passthrough's
 * single forward/reverse chain) lets each stage be ordered independently, so
 * response processors run before response guardrails exactly as
 * 06-execution-chain.md specifies.
 *
 * Guardrails are a deliberate GAP (see ../guardrails): if the resolved overlay
 * ever contains any `guardrails:`, this hook fails loud via the injected
 * `GuardrailEvaluator` (default: `notImplementedGuardrailEvaluator`) rather
 * than silently ignoring them.
 */

import {
  AbstractHook,
  type CallToolRequestHookResult,
  type CallToolRequestWithContext,
  type CallToolResponseHookResult,
  type Hook,
  type InitializeRequestWithContext,
  type InitializeResponseHookResult,
  type ListToolsRequestWithContext,
  type ListToolsResponseHookResult,
  type RequestExtra,
} from "@civic/hook-common";
import type { CallToolResult, InitializeResult, ListToolsResult } from "@modelcontextprotocol/sdk/types.js";

import { resolveCredentialsPath } from "../credentials/schema.js";
import { notImplementedGuardrailEvaluator, type GuardrailEvaluator } from "../guardrails/index.js";
import { logger } from "../lib/logger.js";
import { ProcessorHook } from "../processors/ProcessorHook.js";
import { buildTransformHooks } from "../transforms/buildHooks.js";
import { resolveOverlay } from "./loadProfile.js";
import type { ConnectionIdentity } from "./matches.js";
import type { ProfileDocument } from "./schema.js";

interface OverlayHooks {
  /** Transform hooks in request order: preset-parameter → alias → filter → clone. */
  transformsRequest: Hook[];
  /** Transform hooks in list order (the reverse): clone → filter → alias → preset-parameter. */
  transformsList: Hook[];
  requestProcessors: Hook[];
  responseProcessors: Hook[];
}

export interface IdentityOverride {
  name?: string;
  version?: string;
}

export class ProfileHook extends AbstractHook {
  private identity: ConnectionIdentity;
  private hooks: OverlayHooks;

  constructor(
    private readonly documents: ProfileDocument[],
    private readonly override: IdentityOverride,
    private readonly source: string,
    private readonly guardrailEvaluator: GuardrailEvaluator = notImplementedGuardrailEvaluator,
  ) {
    super();
    // Provisional binding from what's known without serverInfo: overrides +
    // global (no-`matches`) documents. Finalised in processInitializeResult.
    this.identity = { name: override.name, type: "mcp", version: override.version };
    this.hooks = this.buildHooks("startup");
  }

  get name(): string {
    return "ProfileHook";
  }

  private buildHooks(phase: string): OverlayHooks {
    const overlay = resolveOverlay(this.documents, this.identity);

    // Guardrails are a deliberate gap — fail loud at load time rather than
    // silently dropping them. See ../guardrails/stub.ts.
    if (overlay.guardrails.length > 0) {
      this.guardrailEvaluator.evaluate("list", overlay.guardrails, undefined);
    }

    if (overlay.credentials) {
      const c = overlay.credentials;
      logger.info("Credentials strategy declared (not persisted by this SDK)", {
        kind: c.kind,
        ...(c.kind === "file"
          ? { path: resolveCredentialsPath(c.path, this.identity.name), format: c.format }
          : { baseUrl: c.baseUrl, serverId: c.serverId ?? this.identity.name }),
      });
    }

    const transformsRequest = buildTransformHooks(overlay.transforms);
    const requestProcessors = overlay.processors
      .filter((p) => p.enabled && p.stage === "request")
      .sort((a, b) => a.executionIndex - b.executionIndex)
      .map((p) => new ProcessorHook(p));
    const responseProcessors = overlay.processors
      .filter((p) => p.enabled && p.stage === "response")
      .sort((a, b) => a.executionIndex - b.executionIndex)
      .map((p) => new ProcessorHook(p));

    logger.info("Profile overlay resolved", {
      phase,
      source: this.source,
      connection: this.identity,
      boundDocuments: overlay.boundDocuments,
      totalDocuments: overlay.totalDocuments,
      transforms: overlay.transforms.length,
      processors: overlay.processors.length,
      guardrails: overlay.guardrails.length,
      credentials: overlay.credentials?.kind,
    });

    return {
      transformsRequest,
      transformsList: [...transformsRequest].reverse(),
      requestProcessors,
      responseProcessors,
    };
  }

  override async processInitializeResult(
    response: InitializeResult,
    _originalRequest: InitializeRequestWithContext,
    _originalRequestExtra: RequestExtra,
  ): Promise<InitializeResponseHookResult> {
    const info = response.serverInfo as { name?: string; version?: string } | undefined;
    // Overrides win over the upstream's reported serverInfo.
    this.identity = {
      name: this.override.name ?? info?.name,
      type: "mcp",
      version: this.override.version ?? info?.version,
    };
    this.hooks = this.buildHooks("initialize");
    return { resultType: "continue", response } as InitializeResponseHookResult;
  }

  override async processListToolsResult(
    response: ListToolsResult,
    originalRequest: ListToolsRequestWithContext,
    requestExtra: RequestExtra,
  ): Promise<ListToolsResponseHookResult> {
    let current = response;
    // List order: clone → filter → alias → preset-parameter.
    for (const hook of this.hooks.transformsList) {
      const r = await hook.processListToolsResult?.(current, originalRequest, requestExtra);
      if (r && r.resultType === "continue") current = r.response;
    }
    return { resultType: "continue", response: current };
  }

  override async processCallToolRequest(
    request: CallToolRequestWithContext,
    requestExtra: RequestExtra,
  ): Promise<CallToolRequestHookResult> {
    let current = request;
    // Request order: transforms → request processors.
    const chain = [...this.hooks.transformsRequest, ...this.hooks.requestProcessors];
    for (const hook of chain) {
      const r = await hook.processCallToolRequest?.(current, requestExtra);
      if (!r) continue;
      // A hook that wants to short-circuit (e.g. filter's MethodNotFound) wins.
      if (r.resultType !== "continue") return r;
      current = r.request as CallToolRequestWithContext;
    }
    return { resultType: "continue", request: current };
  }

  override async processCallToolResult(
    response: CallToolResult,
    originalRequest: CallToolRequestWithContext,
    requestExtra: RequestExtra,
  ): Promise<CallToolResponseHookResult> {
    let current = response;
    // Response order: response processors (06-execution-chain.md).
    for (const hook of this.hooks.responseProcessors) {
      const r = await hook.processCallToolResult?.(current, originalRequest, requestExtra);
      if (r && r.resultType === "continue") current = r.response;
    }
    return { resultType: "continue", response: current };
  }
}
