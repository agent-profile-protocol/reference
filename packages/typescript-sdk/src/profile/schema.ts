/**
 * One Agent Profile Protocol document.
 *
 * Source of truth: spec/01-matching.md
 *
 * A profile FILE is a YAML stream of these documents (see ./loadProfile.ts).
 * Top-level keys are closed: anything outside the reserved set makes the host
 * refuse to load (01-matching.md "Reserved fields").
 *
 * `version` is the document's flat semver version field (the spec dropped the
 * earlier k8s-style `apiVersion: civic.com/agent-profile/v1alpha1` in favour
 * of a plain `version: 0.1.0`). This schema requires `version`, not
 * `apiVersion`.
 */

import { z } from "zod";
import { valid as validSemver } from "semver";

import { CredentialsSchema } from "../credentials/schema.js";
import { GuardrailSchema } from "../guardrails/schema.js";
import { ProcessorSchema } from "../processors/schema.js";
import { TransformSchema } from "../transforms/schema.js";
import { MatchesSchema } from "./matches.js";

export const ProfileDocumentSchema = z
  .object({
    /** Flat semver version of the document format, e.g. "0.1.0". */
    version: z.string().refine((v) => validSemver(v) !== null, {
      message: "version must be a valid semver string (e.g. \"0.1.0\")",
    }),
    matches: MatchesSchema,
    transforms: z.array(TransformSchema).default([]),
    processors: z.array(ProcessorSchema).default([]),
    guardrails: z.array(GuardrailSchema).default([]),
    credentials: CredentialsSchema.optional(),
    /** Reserved for future doc-level annotations; accepted but not interpreted. */
    metadata: z.record(z.string(), z.unknown()).optional(),
  })
  // Closed format: an unknown top-level key is a hard load error.
  .strict();
export type ProfileDocument = z.infer<typeof ProfileDocumentSchema>;
