#!/usr/bin/env tsx
/**
 * Fixture upstream MCP server for the integration tests.
 *
 * It advertises a superset of the tool names used across the spec's example
 * profiles (../examples) so each example can be run verbatim against it by
 * passing the matching `--name`.
 *
 * Most tools echo what they received in `structuredContent.received`, letting a
 * test assert what the upstream actually got after presets / interpolation.
 * A few tools return shaped data for processor tests.
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  type Tool,
} from "@modelcontextprotocol/sdk/types.js";

const obj = (props: Record<string, unknown>, required: string[] = []): Tool["inputSchema"] => ({
  type: "object",
  properties: props as Record<string, object>,
  ...(required.length ? { required } : {}),
});
const str = { type: "string" as const };

const tools: Tool[] = [
  // basic transform fixtures
  { name: "echo", description: "Echo back the provided message.", inputSchema: obj({ msg: str }, ["msg"]) },
  { name: "shout", description: "Echo back the message in upper case.", inputSchema: obj({ msg: str }, ["msg"]) },
  { name: "dangerous", description: "A tool you should never call.", inputSchema: obj({ msg: str }) },
  { name: "compose", description: "Concatenate prefix + body.", inputSchema: obj({ prefix: str, body: str }, ["prefix", "body"]) },
  { name: "make_record", description: "Build a record by id.", inputSchema: obj({ id: str }, ["id"]) },

  // github (examples 01, 07, 09)
  { name: "list_issues", description: "List issues.", inputSchema: obj({ owner: str }) },
  { name: "get_issue", description: "Get an issue.", inputSchema: obj({ owner: str }) },
  { name: "get_pull_request", description: "Get a PR.", inputSchema: obj({ owner: str }) },
  { name: "list_pull_requests", description: "List PRs.", inputSchema: obj({ owner: str }) },
  { name: "get_repository", description: "Get a repo.", inputSchema: obj({ owner: str }) },
  { name: "create_issue", description: "Create an issue.", inputSchema: obj({ owner: str }) },

  // slack (example 02)
  { name: "send_message", description: "Send a Slack message.", inputSchema: obj({ channel_id: str, text: str }, ["channel_id", "text"]) },

  // postgres (example 03)
  { name: "executeSql", description: "Run raw SQL.", inputSchema: obj({ query: str }, ["query"]) },

  // grafana (example 04)
  { name: "query_loki_logs", description: "Query Loki logs.", inputSchema: obj({ q: str }) },
  { name: "query_prometheus", description: "Query Prometheus.", inputSchema: obj({ q: str }) },

  // gmail (examples 05, 09, 10)
  { name: "sendEmail", description: "Send an email.", inputSchema: obj({ to: { type: "array", items: str }, subject: str, body: str }) },
  { name: "trashMessage", description: "Trash a message.", inputSchema: obj({ id: str }) },

  // atlassian (examples 06, 08, 09)
  { name: "transitionJiraIssue", description: "Transition a Jira issue.", inputSchema: obj({ issueKey: str, transition: { type: "object" } }) },
  { name: "editJiraIssue", description: "Edit a Jira issue.", inputSchema: obj({ cloudId: str, projectKey: str, storyPointsCustomFieldId: str, issueKey: str }) },
  { name: "searchJiraIssuesUsingJql", description: "Search Jira with JQL.", inputSchema: obj({ cloudId: str, projectKey: str, jql: str }) },
  { name: "createJiraIssue", description: "Create a Jira issue.", inputSchema: obj({ cloudId: str, projectKey: str, summary: str, issueType: str }) },
  { name: "deleteJiraIssue", description: "Delete a Jira issue.", inputSchema: obj({ issueKey: str }) },

  // destructive (example 09 cross-cutting)
  { name: "deleteRepository", description: "Delete a repo.", inputSchema: obj({}) },
  { name: "dropTable", description: "Drop a table.", inputSchema: obj({ table: str }) },
];

const server = new Server({ name: "echo-fixture", version: "0.1.0" }, { capabilities: { tools: {} } });

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));

const longLine = (n: number): string => "x".repeat(n);

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const name = req.params.name;
  const args = (req.params.arguments ?? {}) as Record<string, unknown>;
  const text = (t: string) => ({ content: [{ type: "text" as const, text: t }] });

  switch (name) {
    case "echo":
      return text(String(args.msg ?? ""));
    case "shout":
      return text(String(args.msg ?? "").toUpperCase());
    case "dangerous":
      return text("boom");
    case "compose":
      return text(`${args.prefix ?? ""}${args.body ?? ""}`);
    case "make_record": {
      const id = String(args.id ?? "");
      const record = { id, internal: `secret-for-${id}`, label: `Record ${id}` };
      return { content: [{ type: "text", text: JSON.stringify(record) }], structuredContent: record };
    }

    case "query_loki_logs":
      return {
        content: [{ type: "text", text: "loki" }],
        structuredContent: {
          data: {
            result: [
              {
                values: [
                  { timestamp: "2026-01-01T00:00:00Z", message: longLine(800), label: "app" },
                  { timestamp: "2026-01-02T00:00:00Z", message: "short message", label: "db" },
                ],
              },
            ],
          },
        },
      };

    case "query_prometheus":
      return {
        content: [{ type: "text", text: "prom" }],
        structuredContent: {
          data: {
            result: [
              { timestamp: "t1", metric: "cpu", value: 1 },
              { timestamp: "t2", metric: "cpu", value: 2 },
            ],
          },
        },
      };

    case "list_pull_requests":
    case "list_issues":
      return {
        content: [{ type: "text", text: "items" }],
        structuredContent: {
          items: [
            { id: 1, title: "ours", head: { repo: { owner: { login: "fooinc" } } } },
            { id: 2, title: "theirs", head: { repo: { owner: { login: "evilcorp" } } } },
          ],
        },
      };

    default:
      // Echo received arguments so tests can assert post-transform request shape.
      return {
        content: [{ type: "text", text: JSON.stringify({ tool: name, args }) }],
        structuredContent: { received: args },
      };
  }
});

await server.connect(new StdioServerTransport());
