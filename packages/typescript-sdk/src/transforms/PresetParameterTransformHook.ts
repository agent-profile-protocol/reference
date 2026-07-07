/**
 * PresetParameterTransformHook — the `preset-parameter` transform
 * (02-tool-transforms.md).
 *
 *   list stage:    for each matched tool, hides preset params from the
 *                  agent-facing `inputSchema` (unless `hideFromInputSchema:
 *                  false`). For `type: interpolate`, the templated param is
 *                  hidden and its `replacement` slots are exposed instead.
 *   request stage: injects preset values into `arguments` before dispatch.
 *                  Plain hidden presets override; visible presets fill only
 *                  when absent; interpolate presets substitute agent-supplied
 *                  slots into the template.
 *
 * Targetless presets apply to every matched tool; a tool that doesn't declare
 * a named param is skipped at the list stage (debug log), or a startup error
 * when `strict: true`.
 */

import {
  AbstractHook,
  type CallToolRequestHookResult,
  type CallToolRequestWithContext,
  type ListToolsRequestWithContext,
  type ListToolsResponseHookResult,
  type RequestExtra,
} from "@civic/hook-common";
import {
  ErrorCode,
  McpError,
  type ListToolsResult,
  type Tool,
} from "@modelcontextprotocol/sdk/types.js";

import { logger } from "../lib/logger.js";
import { targetMatchesName } from "../profile/target.js";
import type { PresetParamEntry, PresetParameterTransform } from "./schema.js";

type JsonSchema = {
  properties?: Record<string, Record<string, unknown>>;
  required?: string[];
  [k: string]: unknown;
};

/** Substitute `{slot}` markers in a template against a slot→value map. */
function interpolateTemplate(template: string, slots: Record<string, unknown>): string {
  return template.replace(/\{(\w+)\}/g, (whole, slot) =>
    slot in slots ? String(slots[slot]) : whole,
  );
}

export class PresetParameterTransformHook extends AbstractHook {
  constructor(private readonly transform: PresetParameterTransform) {
    super();
  }

  get name(): string {
    return `PresetParameterTransformHook(${this.transform.params.map((p) => p.name).join(",")})`;
  }

  async processListToolsResult(
    response: ListToolsResult,
    _originalRequest: ListToolsRequestWithContext,
    _requestExtra: RequestExtra,
  ): Promise<ListToolsResponseHookResult> {
    const tools = response.tools.map((tool) => {
      if (!targetMatchesName(this.transform.target, tool.name)) return tool;
      return this.rewriteSchema(tool);
    });
    return { resultType: "continue", response: { ...response, tools } } as ListToolsResponseHookResult;
  }

  private rewriteSchema(tool: Tool): Tool {
    const schema = (tool.inputSchema ?? {}) as JsonSchema;
    const properties: Record<string, Record<string, unknown>> = { ...(schema.properties ?? {}) };
    let required = [...(schema.required ?? [])];

    for (const entry of this.transform.params) {
      const declared = entry.name in properties;
      if (!declared) {
        if (this.transform.strict) {
          throw new Error(
            `preset-parameter (strict): tool "${tool.name}" does not declare parameter "${entry.name}".`,
          );
        }
        logger.debug("preset-parameter skips tool lacking param", {
          tool: tool.name,
          param: entry.name,
        });
        continue;
      }

      if (entry.type === "interpolate") {
        // Hide the templated param; expose its slots instead.
        delete properties[entry.name];
        required = required.filter((k) => k !== entry.name);
        for (const [slot, slotSchema] of Object.entries(entry.replacement ?? {})) {
          properties[slot] = slotSchema as Record<string, unknown>;
          if (!("default" in (slotSchema ?? {}))) required.push(slot);
        }
      } else if (entry.hideFromInputSchema) {
        delete properties[entry.name];
        required = required.filter((k) => k !== entry.name);
      }
    }

    const inputSchema = { ...schema, properties } as JsonSchema;
    if (required.length > 0) inputSchema.required = required;
    else delete inputSchema.required;
    return { ...tool, inputSchema: inputSchema as Tool["inputSchema"] };
  }

  async processCallToolRequest(
    request: CallToolRequestWithContext,
    _requestExtra: RequestExtra,
  ): Promise<CallToolRequestHookResult> {
    if (!targetMatchesName(this.transform.target, request.params.name)) {
      return { resultType: "continue", request } as CallToolRequestHookResult;
    }
    const args = { ...((request.params.arguments ?? {}) as Record<string, unknown>) };
    for (const entry of this.transform.params) {
      this.applyEntry(entry, args, request.params.name);
    }
    logger.debug("preset-parameter applied", {
      tool: request.params.name,
      params: this.transform.params.map((p) => p.name),
    });
    return {
      resultType: "continue",
      request: { ...request, params: { ...request.params, arguments: args } },
    } as CallToolRequestHookResult;
  }

  private applyEntry(entry: PresetParamEntry, args: Record<string, unknown>, toolName: string): void {
    if (entry.type === "interpolate") {
      const slots: Record<string, unknown> = {};
      for (const [slot, slotSchema] of Object.entries(entry.replacement ?? {})) {
        const provided = args[slot];
        const fallback = (slotSchema as { default?: unknown })?.default;
        const resolved = provided !== undefined ? provided : fallback;
        if (resolved === undefined) {
          throw new McpError(
            ErrorCode.InvalidParams,
            `Missing required parameter "${slot}" for tool "${toolName}".`,
          );
        }
        slots[slot] = resolved;
        delete args[slot];
      }
      args[entry.name] = interpolateTemplate(String(entry.value), slots);
      return;
    }

    // Plain preset: hidden presets override; visible presets fill only if absent.
    if (entry.hideFromInputSchema || args[entry.name] === undefined) {
      args[entry.name] = entry.value;
    }
  }
}
