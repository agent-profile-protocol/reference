# Vendored spec example profiles

These 10 YAML profiles are **vendored copies** of the Agent Profile Protocol
spec's worked examples (the `examples/` directory in the spec repo). They drive
`examples.integration.test.ts`, which runs each profile through the CLI proxy
(`@agent-profile-protocol/cli`, built on `createProfiledProxy`) against the
`../fixtures/echo-mcp-server.ts` upstream.

## Re-syncing

When the spec's examples change, re-copy them here and re-run the integration
test. One local adaptation is mandatory on each copy:

- **Flat `version:` field.** The spec moved from the k8s-style
  `apiVersion: civic.com/agent-profile/v1alpha1` to a flat `version: 0.1.0`.
  This SDK's `ProfileDocumentSchema` requires `version` (a semver string) and
  rejects `apiVersion`. If a freshly copied example still carries an
  `apiVersion:` line, replace it with `version: 0.1.0`.

## Capability split (current)

- **Transform / processor only — run fully** through the proxy:
  `01`, `02`, `03`, `04`, `08`.
- **Contain `guardrails:` — assert FAIL-LOUD** (guardrail evaluation is the
  deliberate gap, ADR-0001): `05`, `06`, `07`, `09` (cross-cutting doc), `10`
  (guardrail in both docs). These must make proxy startup throw the
  not-implemented guardrail error rather than silently ignore the rules.
