/**
 * ProcessorHook — one `processors[*]` entry (03-processors.md).
 *
 * Processors reshape a request or response body, best-effort: any error is
 * logged and swallowed, leaving the payload untouched. The sole exception is
 * `action: block`, which aborts the call on purpose.
 *
 *   request stage  → setDefault | coerce | enforceFormat | block
 *   response stage → htmlToMarkdown | jsonToCSV | removeFields | pickFields |
 *                    abbreviate | mapRename
 *
 * An optional `when` gates whether the processor runs (detection semantics).
 * `actionPath` (default `$`) selects where the action applies within the body.
 *
 * The condition evaluator and content-transform functions come from the
 * local `../eval` module (the native, civic-free core) rather than the old
 * `@app/guardrail-engine` workspace package.
 */

import {
  AbstractHook,
  type CallToolRequestHookResult,
  type CallToolRequestWithContext,
  type CallToolResponseHookResult,
  type RequestExtra,
} from "@civic/hook-common";
import {
  ErrorCode,
  McpError,
  type CallToolResult,
} from "@modelcontextprotocol/sdk/types.js";

import {
  evaluateCondition,
  resolveNodes,
  setAtPointer,
  transformAbbreviate,
  transformHtmlToMarkdown,
  transformJsonToCsv,
  transformRemoveFields,
  transformRetainFields,
} from "../eval/index.js";
import { logger } from "../lib/logger.js";
import { agentFacingName, targetMatchesName } from "../profile/target.js";
import type { Processor } from "./schema.js";

export class ProcessorHook extends AbstractHook {
  constructor(private readonly processor: Processor) {
    super();
  }

  get name(): string {
    return `ProcessorHook(${this.processor.stage}:${this.processor.action})`;
  }

  override async processCallToolRequest(
    request: CallToolRequestWithContext,
    _requestExtra: RequestExtra,
  ): Promise<CallToolRequestHookResult> {
    if (this.processor.stage !== "request") return { resultType: "continue", request };
    if (!targetMatchesName(this.processor.target, agentFacingName(request.params))) {
      return { resultType: "continue", request };
    }
    const args = (request.params.arguments ?? {}) as Record<string, unknown>;
    if (!this.gatePasses(args)) return { resultType: "continue", request };

    if (this.processor.action === "block") {
      const reason = `Call to "${request.params.name}" blocked by processor.`;
      logger.warn("processor blocking request", { tool: request.params.name });
      throw new McpError(ErrorCode.InvalidRequest, reason);
    }

    try {
      const next = this.applyRequestAction(args);
      return {
        resultType: "continue",
        request: { ...request, params: { ...request.params, arguments: next } },
      };
    } catch (err) {
      logger.warn("processor failed; passing request through", {
        action: this.processor.action,
        error: err instanceof Error ? err.message : String(err),
      });
      return { resultType: "continue", request };
    }
  }

  override async processCallToolResult(
    response: CallToolResult,
    originalRequest: CallToolRequestWithContext,
    _originalRequestExtra: RequestExtra,
  ): Promise<CallToolResponseHookResult> {
    if (this.processor.stage !== "response") return { resultType: "continue", response };
    if (!targetMatchesName(this.processor.target, agentFacingName(originalRequest.params))) {
      return { resultType: "continue", response };
    }
    const { body, writeBack } = openResponseBody(response);
    if (body === undefined) return { resultType: "continue", response };
    if (!this.gatePasses(body)) return { resultType: "continue", response };

    try {
      const next = this.applyResponseAction(body);
      return { resultType: "continue", response: writeBack(next) };
    } catch (err) {
      logger.warn("processor failed; passing response through", {
        action: this.processor.action,
        error: err instanceof Error ? err.message : String(err),
      });
      return { resultType: "continue", response };
    }
  }

  /** True when there is no `when`, or `when` fires against `body`. */
  private gatePasses(body: unknown): boolean {
    if (!this.processor.when) return true;
    return evaluateCondition(body, this.processor.when).fires;
  }

  // ── request actions ──────────────────────────────────────────────────────
  private applyRequestAction(args: Record<string, unknown>): Record<string, unknown> {
    const params = this.processor.actionParams ?? {};
    switch (this.processor.action) {
      case "setDefault": {
        const values = (params.values ?? {}) as Record<string, unknown>;
        const next = { ...args };
        for (const [key, val] of Object.entries(values)) {
          if (next[key] === undefined) next[key] = val;
        }
        return next;
      }
      case "coerce":
        return this.transformAtPath(args, (v) => coerce(v, String(params.type))) as Record<
          string,
          unknown
        >;
      case "enforceFormat":
        return this.transformAtPath(args, (v) => enforceFormat(v, String(params.format))) as Record<
          string,
          unknown
        >;
      default:
        return args;
    }
  }

  // ── response actions ─────────────────────────────────────────────────────
  private applyResponseAction(body: unknown): unknown {
    return this.transformAtPath(body, (value) => this.transformValue(value));
  }

  private transformValue(value: unknown): unknown {
    const params = this.processor.actionParams ?? {};
    switch (this.processor.action) {
      case "pickFields":
        return transformRetainFields(value, { fields: (params.fields ?? []) as string[] });
      case "removeFields":
        return transformRemoveFields(value, { fields: (params.fields ?? []) as string[] });
      case "abbreviate":
        return typeof value === "string"
          ? transformAbbreviate(value, Number(params.maxLength), params.suffix as string | undefined)
          : value;
      case "htmlToMarkdown":
        return typeof value === "string" ? transformHtmlToMarkdown(value, params) : value;
      case "jsonToCSV":
        return Array.isArray(value)
          ? transformJsonToCsv(value, {
              fields: params.fields as string[] | undefined,
              headers: params.includeHeaders as boolean | undefined,
            })
          : value;
      case "mapRename":
        return renameKeys(value, (params.rename ?? {}) as Record<string, string>);
      default:
        return value;
    }
  }

  /** Apply `fn` to every node selected by `actionPath` (default `$`). */
  private transformAtPath(root: unknown, fn: (v: unknown) => unknown): unknown {
    const path = this.processor.actionPath ?? "$";
    const nodes = resolveNodes(root, path);
    let result = root;
    for (const node of nodes) {
      result = setAtPointer(result, node.pointer, fn(node.value));
    }
    return result;
  }
}

/** Coerce a value to a primitive type. */
function coerce(value: unknown, type: string): unknown {
  switch (type) {
    case "string":
      return value == null ? value : String(value);
    case "number":
      return Number(value);
    case "boolean":
      return value === "true" ? true : value === "false" ? false : Boolean(value);
    case "array":
      return Array.isArray(value) ? value : [value];
    default:
      return value;
  }
}

const FORMAT_PATTERNS: Record<string, RegExp> = {
  email: /^[^@\s]+@[^@\s]+\.[^@\s]+$/,
  uri: /^[a-z][a-z0-9+.-]*:\S+$/i,
  iso8601: /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:\d{2})?)?$/,
};

/** Best-effort format check; on mismatch leaves the value unchanged. */
function enforceFormat(value: unknown, format: string): unknown {
  const re = FORMAT_PATTERNS[format];
  if (re && typeof value === "string" && !re.test(value)) {
    logger.warn("enforceFormat: value does not match format; leaving unchanged", { format });
  }
  return value;
}

function renameKeys(value: unknown, rename: Record<string, string>): unknown {
  if (value == null || typeof value !== "object" || Array.isArray(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[rename[k] ?? k] = v;
  }
  return out;
}

/**
 * Expose the JSON body a response processor should operate on, plus a writer
 * to fold the result back into the MCP `CallToolResult`.
 *
 * Prefers `structuredContent`; falls back to JSON parsed from the first text
 * content block. Returns `body: undefined` when there is no JSON to act on.
 */
function openResponseBody(response: CallToolResult): {
  body: unknown;
  writeBack: (next: unknown) => CallToolResult;
} {
  if (response.structuredContent !== undefined) {
    return {
      body: response.structuredContent,
      writeBack: (next) => ({ ...response, structuredContent: next as Record<string, unknown> }),
    };
  }
  const first = response.content?.[0];
  if (first && first.type === "text") {
    try {
      const parsed = JSON.parse(first.text);
      return {
        body: parsed,
        writeBack: (next) => {
          const content = [...response.content];
          content[0] = { ...first, text: JSON.stringify(next) };
          return { ...response, content };
        },
      };
    } catch {
      // not JSON — nothing to do
    }
  }
  return { body: undefined, writeBack: () => response };
}
