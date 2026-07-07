/**
 * FilterTransformHook — the `filter` transform (02-tool-transforms.md).
 *
 *   list stage:    `exclude` drops the listed tools; `include` keeps only them.
 *   request stage: a call to a tool the filter would remove is rejected with
 *                  `MethodNotFound`.
 *
 * `target` is the tool-name list (required for filter). Filter runs after
 * alias on the request leg, so it checks the post-alias (upstream) name — a
 * whitelisted upstream tool reached via an alias still passes.
 */

import {
  AbstractHook,
  type CallToolRequestHookResult,
  type CallToolRequestWithContext,
  type ListToolsRequestWithContext,
  type ListToolsResponseHookResult,
  type RequestExtra,
} from "@civic/hook-common";
import { ErrorCode, McpError, type ListToolsResult } from "@modelcontextprotocol/sdk/types.js";

import { logger } from "../lib/logger.js";
import { targetNames } from "../profile/target.js";
import type { FilterTransform } from "./schema.js";

export class FilterTransformHook extends AbstractHook {
  private readonly names: string[];

  constructor(private readonly transform: FilterTransform) {
    super();
    this.names = targetNames(transform.target) ?? [];
  }

  get name(): string {
    return `FilterTransformHook(${this.transform.mode})`;
  }

  /** Should a tool of this name be hidden / its call rejected? */
  private removes(toolName: string): boolean {
    const listed = this.names.includes(toolName);
    return this.transform.mode === "exclude" ? listed : !listed;
  }

  async processListToolsResult(
    response: ListToolsResult,
    _originalRequest: ListToolsRequestWithContext,
    _requestExtra: RequestExtra,
  ): Promise<ListToolsResponseHookResult> {
    const before = response.tools.length;
    const tools = response.tools.filter((tool) => !this.removes(tool.name));
    logger.debug("filter applied to tools/list", {
      mode: this.transform.mode,
      before,
      after: tools.length,
    });
    return { resultType: "continue", response: { ...response, tools } } as ListToolsResponseHookResult;
  }

  async processCallToolRequest(
    request: CallToolRequestWithContext,
    _requestExtra: RequestExtra,
  ): Promise<CallToolRequestHookResult> {
    if (this.removes(request.params.name)) {
      logger.warn("filter blocking tools/call", { name: request.params.name });
      throw new McpError(
        ErrorCode.MethodNotFound,
        `Tool '${request.params.name}' is not available (filtered).`,
      );
    }
    return { resultType: "continue", request } as CallToolRequestHookResult;
  }
}
