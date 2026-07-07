/**
 * Zod schemas for the Agent Profile Protocol `transforms` list.
 *
 * Source of truth: spec/02-tool-transforms.md
 *
 * Four kinds, flat envelopes (no `spec:` wrapper, no `id`, no nested forms):
 *   - filter            (list + request)
 *   - alias             (list + request)   — terminal rename / re-describe
 *   - clone             (list + request)   — derive a new tool from an existing one
 *   - preset-parameter  (list + request)   — fix / hide / interpolate parameters
 *
 * `target:` is `string | string[] | omitted` (see ../profile/target.ts).
 */

import { z } from "zod";

import { TargetSchema } from "../profile/target.js";

const BaseFields = {
  enabled: z.boolean().default(true),
  executionIndex: z.number().int().default(0),
};

/** `filter` — remove tools from the agent-facing list. `target` is required. */
export const FilterTransformSchema = z.object({
  kind: z.literal("filter"),
  ...BaseFields,
  /** `exclude` removes the listed tools; `include` keeps only them (whitelist). */
  mode: z.enum(["exclude", "include"]),
  /** Required for filter — an omitted target is a load-time error. */
  target: z.union([z.string(), z.array(z.string())]),
});
export type FilterTransform = z.infer<typeof FilterTransformSchema>;

/** `alias` — rename a single tool, optionally re-describing it. Terminal. */
export const AliasTransformSchema = z.object({
  kind: z.literal("alias"),
  ...BaseFields,
  /** The existing tool name. Single string only. */
  target: z.string().min(1),
  /** The new name. When `to === target` this is a description-only alias. */
  to: z.string().min(1),
  /** Optional new description; omitting it preserves the original. */
  description: z.string().optional(),
});
export type AliasTransform = z.infer<typeof AliasTransformSchema>;

/** `clone` — produce a new tool from an existing one. Both stay visible. */
export const CloneTransformSchema = z.object({
  kind: z.literal("clone"),
  ...BaseFields,
  /** The source tool (may be one a later `filter` hides). Single string only. */
  target: z.string().min(1),
  /** The new tool's name; must be unique in the materialised list. */
  to: z.string().min(1),
  /** Optional description override for the clone. */
  description: z.string().optional(),
});
export type CloneTransform = z.infer<typeof CloneTransformSchema>;

/**
 * One entry under a preset-parameter's `params`. Either a plain value or an
 * `interpolate` template that exposes named slots to the agent.
 */
export const PresetParamEntrySchema = z.object({
  /** The parameter name in the tool's inputSchema. */
  name: z.string().min(1),
  /** Plain value, or — for `type: interpolate` — the template string. */
  value: z.unknown(),
  /** Only `interpolate` is defined in v1. Omit for a plain value. */
  type: z.literal("interpolate").optional(),
  /**
   * Required when `type: interpolate`. Map keyed by slot name; each value is a
   * JSON Schema for that slot, exposed to the agent verbatim.
   */
  replacement: z.record(z.string(), z.record(z.string(), z.unknown())).optional(),
  /** When false, the agent still sees the parameter and may override the preset. */
  hideFromInputSchema: z.boolean().default(true),
});
export type PresetParamEntry = z.infer<typeof PresetParamEntrySchema>;

/** `preset-parameter` — fix / supply / interpolate parameter values. */
export const PresetParameterTransformSchema = z.object({
  kind: z.literal("preset-parameter"),
  ...BaseFields,
  /** Omitted target → every tool in the matched connection. */
  target: TargetSchema,
  params: z.array(PresetParamEntrySchema).min(1),
  /** When true, a tool missing a named param is a startup error (else a debug-log skip). */
  strict: z.boolean().default(false),
});
export type PresetParameterTransform = z.infer<typeof PresetParameterTransformSchema>;

export const TransformSchema = z.discriminatedUnion("kind", [
  FilterTransformSchema,
  AliasTransformSchema,
  CloneTransformSchema,
  PresetParameterTransformSchema,
]);
export type Transform = z.infer<typeof TransformSchema>;
