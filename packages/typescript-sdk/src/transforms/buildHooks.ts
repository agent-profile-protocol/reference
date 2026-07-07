/**
 * Compose a hook chain from the parsed `transforms` list.
 *
 * Source of truth: spec/06-execution-chain.md
 *
 * The passthrough runs REQUEST hooks in registration order and RESPONSE hooks
 * (which includes `tools/list`) in REVERSE registration order. A single
 * registration order therefore has to serve both stages.
 *
 * Registration: `[preset-parameter, alias, filter, clone]`.
 *
 *   - LIST stage (reverse) → clone → filter → alias → preset-parameter.
 *     Exactly the spec's recommended list order: clone introduces derived
 *     tools before filter can hide their source; alias renames the survivors;
 *     preset-parameter hides params on the final names.
 *
 *   - REQUEST stage (forward) → preset-parameter → alias → filter → clone.
 *     Preset fires on the agent-facing name; alias rewrites alias→upstream;
 *     filter then sees the post-alias name (so a whitelisted upstream tool
 *     reached via an alias passes); clone finally rewrites clone→base. A
 *     direct call to a filtered-but-cloned source is still rejected because
 *     filter runs before the clone rewrite.
 *
 * Within a kind, entries sort by `executionIndex` ascending. Disabled
 * transforms are dropped.
 */

import type { Hook } from "@civic/hook-common";

import { AliasTransformHook } from "./AliasTransformHook.js";
import { CloneTransformHook } from "./CloneTransformHook.js";
import { FilterTransformHook } from "./FilterTransformHook.js";
import { PresetParameterTransformHook } from "./PresetParameterTransformHook.js";
import type {
  AliasTransform,
  CloneTransform,
  FilterTransform,
  PresetParameterTransform,
  Transform,
} from "./schema.js";

export function buildTransformHooks(transforms: Transform[]): Hook[] {
  const enabled = transforms.filter((t) => t.enabled);
  const byKind = <K extends Transform["kind"]>(kind: K) =>
    enabled
      .filter((t): t is Extract<Transform, { kind: K }> => t.kind === kind)
      .sort((a, b) => a.executionIndex - b.executionIndex);

  return [
    ...byKind("preset-parameter").map(
      (t: PresetParameterTransform) => new PresetParameterTransformHook(t),
    ),
    ...byKind("alias").map((t: AliasTransform) => new AliasTransformHook(t)),
    ...byKind("filter").map((t: FilterTransform) => new FilterTransformHook(t)),
    ...byKind("clone").map((t: CloneTransform) => new CloneTransformHook(t)),
  ];
}
