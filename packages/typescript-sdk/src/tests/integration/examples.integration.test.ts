/**
 * End-to-end behavioural tests that run the spec's own example profiles
 * (../examples) through the CLI proxy against the echo fixture upstream.
 *
 *   MCP client → @agent-profile-protocol/cli (createProfiledProxy) → echo fixture
 *
 * The CLI is spawned as a subprocess over stdio (its `stdio.ts` calls the
 * SDK's `createProfiledProxy`), so this exercises the real public API path
 * end-to-end. Each scenario passes the `--name` the example's `matches` block
 * selects, so the relevant document binds and its overlay applies.
 *
 * This file doubles as living documentation of the current capability
 * boundary:
 *   - Transform / processor examples (01, 02, 03, 04, 08) run FULLY.
 *   - Guardrail examples (05, 06, 07, 09, 10) must FAIL LOUD at proxy startup,
 *     because guardrail evaluation is the deliberate gap (ADR-0001).
 */

import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, describe, expect, it } from "vitest";

const HERE = dirname(fileURLToPath(import.meta.url));
const SDK_ROOT = resolve(HERE, "../../..");
const REPO_ROOT = resolve(SDK_ROOT, "../..");
const TSX_BIN = resolve(SDK_ROOT, "node_modules/.bin/tsx");
const CLI_ENTRY = resolve(SDK_ROOT, "../cli/src/stdio.ts");
const ECHO_FIXTURE = resolve(HERE, "../fixtures/echo-mcp-server.ts");
const EXAMPLES = resolve(HERE, "../examples");

const TEST_TIMEOUT = 30_000;

function proxyArgs(exampleFile: string, name: string, version = "0.1.0"): string[] {
  return [
    CLI_ENTRY,
    "--profile", resolve(EXAMPLES, exampleFile),
    "--name", name,
    "--version", version,
    "--transport", "stdio",
    "--", TSX_BIN, ECHO_FIXTURE,
  ];
}

// ── run-fully harness: connect an MCP client to the spawned proxy ───────────

let open: Client | undefined;

afterEach(async () => {
  await open?.close();
  open = undefined;
});

async function connect(exampleFile: string, name: string): Promise<Client> {
  const transport = new StdioClientTransport({
    command: TSX_BIN,
    args: proxyArgs(exampleFile, name),
    cwd: REPO_ROOT,
    stderr: "pipe",
  });
  const client = new Client({ name: "examples-it", version: "0.0.0" });
  await client.connect(transport);
  open = client;
  return client;
}

const names = async (c: Client) => (await c.listTools()).tools.map((t) => t.name).sort();
const call = (c: Client, name: string, args: Record<string, unknown>) =>
  c.callTool({ name, arguments: args }) as Promise<CallToolResult>;
const received = (res: CallToolResult) =>
  (res.structuredContent as { received?: Record<string, unknown> } | undefined)?.received;

// ── fail-loud harness: spawn the proxy and capture its exit + stderr ────────

interface ExitResult {
  code: number | null;
  stderr: string;
}

function runProxyToExit(exampleFile: string, name: string): Promise<ExitResult> {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(TSX_BIN, proxyArgs(exampleFile, name), {
      cwd: REPO_ROOT,
      stdio: ["ignore", "ignore", "pipe"],
    });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.on("error", rejectPromise);
    child.on("exit", (code) => resolvePromise({ code, stderr }));
  });
}

// ── transform / processor examples — RUN FULLY ──────────────────────────────

describe("example 01 — filter to essentials (github)", () => {
  it(
    "exposes only the five whitelisted tools",
    async () => {
      const c = await connect("01-filter-to-essentials.yaml", "github");
      expect(await names(c)).toEqual([
        "get_issue",
        "get_pull_request",
        "get_repository",
        "list_issues",
        "list_pull_requests",
      ]);
    },
    TEST_TIMEOUT,
  );
});

describe("example 02 — alias and constrain (slack)", () => {
  it(
    "shows only the aliased tool, hides channel_id, and presets it on dispatch",
    async () => {
      const c = await connect("02-alias-and-constrain.yaml", "slack");
      const tools = (await c.listTools()).tools;
      expect(tools.map((t) => t.name)).toEqual(["send_dm_to_alex"]);
      const schema = tools[0].inputSchema as { properties?: Record<string, unknown> };
      expect(schema.properties && "channel_id" in schema.properties).toBe(false);

      const res = await call(c, "send_dm_to_alex", { text: "hi" });
      expect(received(res)).toMatchObject({ channel_id: "D000000000", text: "hi" });
    },
    TEST_TIMEOUT,
  );
});

describe("example 03 — clone narrow views (postgres)", () => {
  it(
    "hides executeSql, exposes the clones, and interpolates the query",
    async () => {
      const c = await connect("03-clone-narrow-views.yaml", "postgres");
      const list = await names(c);
      expect(list).not.toContain("executeSql");
      expect(list).toEqual(
        expect.arrayContaining(["findUserByEmail", "listActiveOrders", "reportMonthlyRevenue"]),
      );

      const res = await call(c, "findUserByEmail", { email: "alice@example.com" });
      const query = received(res)?.query as string;
      expect(query).toContain("alice@example.com");
      expect(query).toContain("FROM users");
    },
    TEST_TIMEOUT,
  );
});

describe("example 04 — response post-processor (grafana)", () => {
  it(
    "pickFields + abbreviate trim Loki logs; jsonToCSV collapses Prometheus",
    async () => {
      const c = await connect("04-response-postprocessor.yaml", "grafana");

      const loki = await call(c, "query_loki_logs", {});
      const values = (loki.structuredContent as { data: { result: Array<{ values: Array<Record<string, unknown>> }> } })
        .data.result[0].values;
      expect(Object.keys(values[0]).sort()).toEqual(["message", "timestamp"]); // label dropped
      expect((values[0].message as string).length).toBeLessThan(800); // abbreviated

      const prom = await call(c, "query_prometheus", {});
      const csv = (prom.structuredContent as { data: { result: unknown } }).data.result;
      expect(typeof csv).toBe("string");
      expect(csv as string).toContain("timestamp");
    },
    TEST_TIMEOUT,
  );
});

describe("example 08 — project-context overlay (atlassian)", () => {
  it(
    "presets the FOO project IDs across tools and keeps the re-described tools listed",
    async () => {
      const c = await connect("08-project-context-overlay.yaml", "atlassian");

      // No filter — the (re-described) tools stay visible.
      const list = await names(c);
      expect(list).toEqual(expect.arrayContaining(["searchJiraIssuesUsingJql", "createJiraIssue", "editJiraIssue"]));

      // editJiraIssue receives the locked cloudId / projectKey plus its
      // targeted story-point custom-field id.
      const res = await call(c, "editJiraIssue", { issueKey: "FOO-1" });
      expect(received(res)).toMatchObject({
        issueKey: "FOO-1",
        cloudId: "00000000-0000-0000-0000-000000000000",
        projectKey: "FOO",
        storyPointsCustomFieldId: "customfield_00000",
      });
    },
    TEST_TIMEOUT,
  );
});

// ── guardrail examples — FAIL LOUD (ADR-0001 gap) ───────────────────────────

const GUARDRAIL_EXAMPLES: Array<{ file: string; name: string; label: string }> = [
  { file: "05-email-recipient-whitelist.yaml", name: "gmail", label: "05 — email recipient whitelist" },
  { file: "06-jira-transition-gate.yaml", name: "atlassian", label: "06 — jira transition gate" },
  { file: "07-github-team-scope.yaml", name: "github", label: "07 — github team scope" },
  { file: "09-multi-connection-overlay.yaml", name: "gmail", label: "09 — multi-connection overlay (cross-cutting guardrail)" },
  { file: "10-credentials-swap.yaml", name: "gmail", label: "10 — credentials swap (guardrail in both docs)" },
];

describe("guardrail examples fail loud (guardrail evaluation is the ADR-0001 gap)", () => {
  for (const { file, name, label } of GUARDRAIL_EXAMPLES) {
    it(
      `${label}: proxy startup exits non-zero with the not-implemented guardrail error`,
      async () => {
        const { code, stderr } = await runProxyToExit(file, name);
        expect(code).toBe(1);
        expect(stderr).toMatch(/guardrail/i);
        expect(stderr).toMatch(/not yet implemented|not implemented|not supported/i);
      },
      TEST_TIMEOUT,
    );
  }
});
