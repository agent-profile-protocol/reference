# Agent Profile Protocol — reference implementation

The reference TypeScript implementation of the
[Agent Profile Protocol](https://github.com/agent-profile-protocol/spec): a
declarative overlay that sits between an agent and an upstream MCP server and
reshapes what the agent sees and does — matching, tool transforms, request/
response processors, and (soon) guardrails.

This repo is a pnpm + turbo monorepo with two packages:

| Package | What it is |
| --- | --- |
| [`@agent-profile-protocol/reference`](./packages/typescript-sdk) | The **in-code SDK** — wrap one upstream MCP server with a profile overlay from your own process. |
| [`@agent-profile-protocol/cli`](./packages/cli) | A thin **stdio proxy** (`app-proxy`) that applies a profile to an upstream, built on the SDK. |

Both target profile documents at protocol `version: 0.1.0`.

## What a profile does

A profile is a multi-document YAML stream. Each document binds to a connection
via `matches` and attaches overlays. This one whitelists five GitHub tools:

```yaml
version: 0.1.0
matches:
  name: github
transforms:
  - kind: filter
    mode: include
    target: [list_issues, get_issue, get_pull_request, list_pull_requests, get_repository]
```

See the [spec](https://github.com/agent-profile-protocol/spec) for the full
model and the [`examples/`](https://github.com/agent-profile-protocol/spec/tree/main/examples)
for ten worked profiles (all exercised end-to-end by this repo's tests).

## Install

```bash
pnpm add @agent-profile-protocol/reference
# or, for the CLI:
pnpm add -g @agent-profile-protocol/cli
```

## Use it in code

```ts
import { readProfileDocuments, createProfiledProxy } from "@agent-profile-protocol/reference";

const { documents, source } = await readProfileDocuments("profile.yaml");

const proxy = await createProfiledProxy({
  documents,
  profileSource: source,
  upstream: {
    type: "stdio",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-github"],
  },
  // Connection identity is normally read from the upstream's `initialize`
  // handshake; override it when the reported serverInfo doesn't match your
  // profile's `matches`.
  connectionOverride: { name: "github" },
});

// ...the agent now talks to the profiled surface over stdio...
await proxy.stop();
```

`upstream` is a plain-data `ProxyTarget` — `stdio` (`command`/`args`/`env`) or
`httpStream`/`sse` (`url`/`headers`). You never import the underlying transport
classes.

## Use it as a proxy (CLI)

```bash
# stdio upstream (everything after `--` is the spawned server)
app-proxy --profile profile.yaml --name github \
  --transport stdio -- npx -y @modelcontextprotocol/server-github

# http upstream
app-proxy --profile profile.yaml --transport httpStream --url https://example.com/mcp
```

| Flag | Meaning |
| --- | --- |
| `--profile <path>` | The profile file (multi-document YAML stream). |
| `--transport stdio\|httpStream\|sse` | Upstream transport. |
| `--url <url>` | Upstream URL (http transports). |
| `--name` / `--version` | Override the connection identity otherwise read from the upstream's `initialize` serverInfo. `matches.version` is a SemVer *range* tested against the reported (opaque) version. |
| `--env KEY=VAL` / `--header KEY:VAL` | Extra spawned-process env / request headers. |
| `-- <command> <args>` | The stdio upstream to spawn. |

## What's implemented

| Layer | Status |
| --- | --- |
| `matches` (connection binding, multi-document composition) | ✅ |
| `transforms` — `filter`, `alias`, `clone`, `preset-parameter` (incl. `interpolate`) | ✅ |
| `processors` — `pickFields`/`removeFields`/`abbreviate`/`jsonToCSV`/`htmlToMarkdown`/… | ✅ |
| `credentials` — `file` / `authz-api` (parse + validate; persistence is a host concern) | ✅ |
| `guardrails` — `block` / `redact` / `require-approval` | ⚠️ **deliberate gap** |

**Guardrails are not yet implemented.** A profile whose bound documents declare
`guardrails:` **fails loud at load time** rather than silently ignoring them.
The evaluation core is pluggable — `createProfiledProxy` accepts a
`guardrailEvaluator`, defaulting to a stub that throws. A protocol-native
evaluation engine is planned; see the ADR in the spec repo. Profiles that use
only transforms, processors, and credentials run fully today.

## Repo layout

```
packages/
  typescript-sdk/   @agent-profile-protocol/reference
    src/
      profile/       matching + document loading
      transforms/    the four tool-definition transforms
      processors/    request/response body reshaping
      credentials/   file / authz-api persistence config
      eval/          the native condition + transform core (used by processors)
      guardrails/    schema + evaluator port + not-implemented stub (the gap)
      wrap.ts        createProfiledProxy — the public entrypoint
  cli/              @agent-profile-protocol/cli — the `app-proxy` bin
```

## Development

```bash
pnpm install
pnpm build       # tsc, both packages
pnpm typecheck
pnpm test        # unit + the 10 spec examples driven through an echo MCP server
```

CI runs install / build / typecheck / test on Node 20 and 22 for every push and PR.

## Related repos

- [`spec`](https://github.com/agent-profile-protocol/spec) — the protocol specification (authoritative).
- [`conformance`](https://github.com/agent-profile-protocol/conformance) — language-agnostic conformance fixtures.
- [`community`](https://github.com/agent-profile-protocol/community) — governance, RFC process, code of conduct.

## License

MIT — see [LICENSE](./LICENSE).
