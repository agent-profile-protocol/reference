/**
 * Smoke tests for the profile loader + matcher + guardrail gap, using small
 * inline YAML fixtures (no dependency on the sibling spec `examples/` dir).
 */
import { describe, expect, it } from "vitest";

import { notImplementedGuardrailEvaluator } from "../guardrails/index.js";
import { resolveOverlay, parseProfile } from "./loadProfile.js";
import type { ConnectionIdentity } from "./matches.js";
import { ProfileHook } from "./ProfileHook.js";

const conn = (name: string, version = "0.1.0"): ConnectionIdentity => ({
  name,
  type: "mcp",
  version,
});

describe("parseProfile", () => {
  it("requires `version`, not `apiVersion`", () => {
    const withApiVersion = `
apiVersion: civic.com/agent-profile/v1alpha1
matches:
  name: github
`;
    expect(() => parseProfile(withApiVersion, "inline")).toThrow(/version/);

    const withVersion = `
version: 0.1.0
matches:
  name: github
`;
    const docs = parseProfile(withVersion, "inline");
    expect(docs).toHaveLength(1);
    expect(docs[0].version).toBe("0.1.0");
  });

  it("rejects a non-semver version string", () => {
    const raw = `
version: not-a-semver
matches:
  name: github
`;
    expect(() => parseProfile(raw, "inline")).toThrow(/semver/);
  });
});

describe("resolveOverlay", () => {
  const raw = `
version: 0.1.0
matches:
  name: github
  version: "^0.1"

transforms:
  - kind: filter
    mode: include
    target: [list_issues, get_issue]
---
version: 0.1.0
# no \`matches\` — binds unconditionally

processors:
  - stage: response
    action: removeFields
    actionParams:
      fields: [internal]
`;

  it("binds the matched document plus the global (no-matches) document", () => {
    const docs = parseProfile(raw, "inline");
    expect(docs).toHaveLength(2);

    const overlay = resolveOverlay(docs, conn("github"));
    expect(overlay.boundDocuments).toBe(2);
    expect(overlay.transforms).toHaveLength(1);
    expect(overlay.transforms[0]).toMatchObject({ kind: "filter", mode: "include" });
    expect(overlay.processors).toHaveLength(1);
  });

  it("only the global document binds for a non-matching connection", () => {
    const docs = parseProfile(raw, "inline");
    const overlay = resolveOverlay(docs, conn("slack"));
    expect(overlay.boundDocuments).toBe(1);
    expect(overlay.transforms).toHaveLength(0);
    expect(overlay.processors).toHaveLength(1);
  });
});

describe("guardrails gap", () => {
  it("a profile with no guardrails: builds hooks fine", () => {
    const raw = `
version: 0.1.0
transforms:
  - kind: filter
    mode: include
    target: [echo]
`;
    const docs = parseProfile(raw, "inline");
    expect(() => new ProfileHook(docs, {}, "inline")).not.toThrow();
  });

  it("a profile declaring guardrails: fails loud at construction time", () => {
    const raw = `
version: 0.1.0
guardrails:
  - stage: request
    when: { schemaPath: "$.owner", operator: not_equals, value: fooinc }
    outcome: block
`;
    const docs = parseProfile(raw, "inline");
    expect(() => new ProfileHook(docs, {}, "inline")).toThrow(
      /Guardrail evaluation is not yet implemented/,
    );
  });

  it("the default evaluator is the stub, and it always throws", () => {
    expect(() => notImplementedGuardrailEvaluator.evaluate("request", [], {})).toThrow(
      /not yet implemented/,
    );
  });
});
