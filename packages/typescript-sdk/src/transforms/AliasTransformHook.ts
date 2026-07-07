/**
 * AliasTransformHook — the `alias` transform (02-tool-transforms.md).
 *
 *   list stage:    renames `target` → `to` (optionally re-describing). When
 *                  `to === target` it is a description-only alias (no rename).
 *   request stage: a call to `to` is rewritten back to `target` (the upstream
 *                  name) before dispatch.
 *
 * Alias is terminal: after the list stage the `target` name no longer exists,
 * so later transforms must reference `to`.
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
import type { AliasTransform } from "./schema.js";

export class AliasTransformHook extends AbstractHook {
  constructor(private readonly transform: AliasTransform) {
    super();
  }

  get name(): string {
    return `AliasTransformHook(${this.transform.target}→${this.transform.to})`;
  }

  async processListToolsResult(
    response: ListToolsResult,
    _originalRequest: ListToolsRequestWithContext,
    _requestExtra: RequestExtra,
  ): Promise<ListToolsResponseHookResult> {
    const { target, to, description } = this.transform;
    const tools = response.tools.map((tool) => {
      if (tool.name !== target) return tool;
      logger.debug("alias applied", { from: target, to, reDescribe: description !== undefined });
      return {
        ...tool,
        name: to,
        ...(description !== undefined ? { description } : {}),
        _meta: { ...(tool._meta ?? {}), upstreamName: tool.name },
      };
    });
    return { resultType: "continue", response: { ...response, tools } } as ListToolsResponseHookResult;
  }

  async processCallToolRequest(
    request: CallToolRequestWithContext,
    _requestExtra: RequestExtra,
  ): Promise<CallToolRequestHookResult> {
    const { target, to } = this.transform;
    if (request.params.name !== to || to === target) {
      return { resultType: "continue", request } as CallToolRequestHookResult;
    }
    logger.debug("alias rewriting call", { from: to, to: target });
    const meta = (request.params._meta as Record<string, unknown> | undefined) ?? {};
    return {
      resultType: "continue",
      request: {
        ...request,
        params: {
          ...request.params,
          name: target,
          // Preserve the original agent-facing name for downstream targeting.
          _meta: { ...meta, [AGENT_NAME_META]: meta[AGENT_NAME_META] ?? to },
        },
      },
    } as CallToolRequestHookResult;
  }
}
