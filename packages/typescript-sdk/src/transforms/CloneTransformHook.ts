/**
 * CloneTransformHook — the `clone` transform (02-tool-transforms.md).
 *
 *   list stage:    emits a NEW tool `to`, derived from `target` (inputSchema /
 *                  outputSchema inherited, description optionally overridden).
 *                  The source stays in the list — clone never removes it.
 *   request stage: a call to `to` is rewritten to `target` (the upstream name).
 *
 * The clone produces a real new name; presets and response reshaping are
 * separate `preset-parameter` transforms / `pickFields` processors.
 */

import {
  AbstractHook,
  type CallToolRequestHookResult,
  type CallToolRequestWithContext,
  type ListToolsRequestWithContext,
  type ListToolsResponseHookResult,
  type RequestExtra,
} from "@civic/hook-common";
import type { ListToolsResult } from "@modelcontextprotocol/sdk/types.js";

import { logger } from "../lib/logger.js";
import { AGENT_NAME_META } from "../profile/target.js";
import type { CloneTransform } from "./schema.js";

export class CloneTransformHook extends AbstractHook {
  constructor(private readonly transform: CloneTransform) {
    super();
  }

  get name(): string {
    return `CloneTransformHook(${this.transform.target}→${this.transform.to})`;
  }

  async processListToolsResult(
    response: ListToolsResult,
    _originalRequest: ListToolsRequestWithContext,
    _requestExtra: RequestExtra,
  ): Promise<ListToolsResponseHookResult> {
    const { target, to, description } = this.transform;
    const baseIdx = response.tools.findIndex((tool) => tool.name === target);
    if (baseIdx === -1) {
      logger.warn("clone source not found in tools/list", { source: target, clone: to });
      return { resultType: "continue", response } as ListToolsResponseHookResult;
    }
    const base = response.tools[baseIdx];
    const cloned = {
      ...base,
      name: to,
      description: description ?? base.description,
      _meta: { ...(base._meta ?? {}), upstreamName: base.name },
    };
    // Insert right after the source so list ordering stays predictable.
    const tools = [
      ...response.tools.slice(0, baseIdx + 1),
      cloned,
      ...response.tools.slice(baseIdx + 1),
    ];
    logger.debug("clone emitted", { from: target, to });
    return { resultType: "continue", response: { ...response, tools } } as ListToolsResponseHookResult;
  }

  async processCallToolRequest(
    request: CallToolRequestWithContext,
    _requestExtra: RequestExtra,
  ): Promise<CallToolRequestHookResult> {
    const { target, to } = this.transform;
    if (request.params.name !== to) {
      return { resultType: "continue", request } as CallToolRequestHookResult;
    }
    logger.debug("clone rewriting call", { from: to, to: target });
    const meta = (request.params._meta as Record<string, unknown> | undefined) ?? {};
    return {
      resultType: "continue",
      request: {
        ...request,
        params: {
          ...request.params,
          name: target,
          _meta: { ...meta, [AGENT_NAME_META]: meta[AGENT_NAME_META] ?? to },
        },
      },
    } as CallToolRequestHookResult;
  }
}
