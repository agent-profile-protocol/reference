/**
 * `@agent-profile-protocol/reference` — an in-code SDK that wraps a single
 * upstream MCP server with an Agent Profile Protocol profile overlay
 * (matching, transforms, processors, credentials, and — once a native engine
 * lands — guardrails).
 *
 * The main entrypoint is `createProfiledProxy` (see `./wrap.ts`). Everything
 * else exported here is the profile document model: types + zod schemas for
 * `matches`, `transforms`, `processors`, `credentials`, and `guardrails`, plus
 * the loader/matcher helpers used to turn a profile file into an effective
 * overlay for a given connection.
 */

// ── public API: build + run a profiled proxy ────────────────────────────────
export {
  createProfiledProxy,
  type CreateProfiledProxyOptions,
  type ProfiledProxy,
  type ProxyTarget,
} from "./wrap.js";

// ── profile: documents, matching, loading ───────────────────────────────────
export { ProfileDocumentSchema, type ProfileDocument } from "./profile/schema.js";
export {
  MatcherBlockSchema,
  MatchesSchema,
  matchesConnection,
  type ConnectionIdentity,
  type MatcherBlock,
  type Matches,
} from "./profile/matches.js";
export {
  AGENT_NAME_META,
  TargetSchema,
  agentFacingName,
  singleTargetName,
  targetMatchesName,
  targetNames,
  type Target,
} from "./profile/target.js";
export {
  parseProfile,
  readProfileDocuments,
  resolveOverlay,
  type EffectiveOverlay,
} from "./profile/loadProfile.js";
export { ProfileHook, type IdentityOverride } from "./profile/ProfileHook.js";

// ── transforms ───────────────────────────────────────────────────────────────
export {
  AliasTransformSchema,
  CloneTransformSchema,
  FilterTransformSchema,
  PresetParamEntrySchema,
  PresetParameterTransformSchema,
  TransformSchema,
  type AliasTransform,
  type CloneTransform,
  type FilterTransform,
  type PresetParamEntry,
  type PresetParameterTransform,
  type Transform,
} from "./transforms/schema.js";
export { buildTransformHooks } from "./transforms/buildHooks.js";

// ── processors ───────────────────────────────────────────────────────────────
export {
  ActionSchema,
  OperatorSchema,
  ProcessorSchema,
  WhenSchema,
  type Action,
  type Operator,
  type Processor,
  type When,
} from "./processors/schema.js";
export { ProcessorHook } from "./processors/ProcessorHook.js";

// ── credentials ──────────────────────────────────────────────────────────────
export {
  AuthzApiCredentialsSchema,
  CredentialsSchema,
  FileCredentialsSchema,
  resolveCredentialsPath,
  type AuthzApiCredentials,
  type Credentials,
  type FileCredentials,
} from "./credentials/schema.js";

// ── guardrails (the deliberate gap — see ./guardrails/port.ts) ─────────────
export {
  GUARDRAILS_NOT_IMPLEMENTED_MESSAGE,
  GuardrailSchema,
  GuardrailWhenSchema,
  effectiveOnNoMatch,
  notImplementedGuardrailEvaluator,
  type Guardrail,
  type GuardrailDecision,
  type GuardrailEvaluator,
  type GuardrailStage,
  type GuardrailWhen,
} from "./guardrails/index.js";

// ── eval: the native condition/transform core used by processors ───────────
export {
  PRESENCE_OPERATORS,
  SPEC_OPERATORS,
  evaluateCondition,
  getAtPointer,
  operatorMatches,
  pointerUp,
  resolveNodes,
  setAtPointer,
  transformAbbreviate,
  transformHtmlToMarkdown,
  transformJsonToCsv,
  transformRedact,
  transformRemoveFields,
  transformRetainFields,
  type AbbreviateParams,
  type Condition,
  type ConditionResult,
  type HtmlToMarkdownParams,
  type JsonNode,
  type JsonToCsvParams,
  type RemoveFieldsParams,
  type RetainFieldsParams,
  type SpecOperator,
} from "./eval/index.js";

// ── misc ─────────────────────────────────────────────────────────────────────
export { logger } from "./lib/logger.js";
