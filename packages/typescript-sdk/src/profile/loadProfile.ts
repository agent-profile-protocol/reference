/**
 * Load a profile FILE (a YAML stream of documents) and resolve the effective
 * overlay for a single connection.
 *
 * Source of truth: spec/01-matching.md
 *
 * Lifecycle (steps 2-4 of the spec; this SDK wraps exactly one connection at a
 * time per `ProfileHook`):
 *   2. Parse the YAML stream; validate each document. Parse errors fail loud.
 *   3. Per-document matching against the connection identity → the bound set.
 *   4. Concatenate the bound documents' transforms / processors / guardrails
 *      in document order. At most one `credentials:` may bind (else a load
 *      error).
 */

import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { parseAllDocuments } from "yaml";

import type { Credentials } from "../credentials/schema.js";
import type { Guardrail } from "../guardrails/schema.js";
import type { Processor } from "../processors/schema.js";
import type { Transform } from "../transforms/schema.js";
import { type ConnectionIdentity, matchesConnection } from "./matches.js";
import { type ProfileDocument, ProfileDocumentSchema } from "./schema.js";

export interface EffectiveOverlay {
  transforms: Transform[];
  processors: Processor[];
  guardrails: Guardrail[];
  credentials?: Credentials;
  /** How many of the file's documents bound to this connection. */
  boundDocuments: number;
  /** Total documents in the file. */
  totalDocuments: number;
}

/** Parse + validate every document in a profile file. Fails loud on any error. */
export function parseProfile(raw: string, source: string): ProfileDocument[] {
  const docs = parseAllDocuments(raw);
  const parsed: ProfileDocument[] = [];

  docs.forEach((doc, index) => {
    if (doc.errors.length > 0) {
      throw new Error(
        `Profile ${source}: YAML parse error in document ${index + 1}: ${doc.errors[0].message}`,
      );
    }
    const js = doc.toJSON();
    // A comment-only / empty document is legal filler in a stream — skip it.
    if (js === null || js === undefined) return;

    const result = ProfileDocumentSchema.safeParse(js);
    if (!result.success) {
      const issue = result.error.issues[0];
      const path = issue.path.join(".") || "(root)";
      throw new Error(
        `Profile ${source}: document ${index + 1} is invalid at \`${path}\`: ${issue.message}`,
      );
    }
    parsed.push(result.data);
  });

  return parsed;
}

/** Resolve the bound documents into a single overlay for `conn`. */
export function resolveOverlay(
  documents: ProfileDocument[],
  conn: ConnectionIdentity,
): EffectiveOverlay {
  const transforms: Transform[] = [];
  const processors: Processor[] = [];
  const guardrails: Guardrail[] = [];
  let credentials: Credentials | undefined;
  let credentialsFromDoc: number | undefined;
  let bound = 0;

  documents.forEach((doc, index) => {
    if (!matchesConnection(doc.matches, conn)) return;
    bound += 1;
    transforms.push(...doc.transforms);
    processors.push(...doc.processors);
    guardrails.push(...doc.guardrails);

    if (doc.credentials) {
      if (credentials) {
        throw new Error(
          `Two binding documents declare \`credentials:\` for connection "${conn.name ?? "(unnamed)"}" ` +
            `(documents ${credentialsFromDoc} and ${index + 1}). Persistence is single-valued; ` +
            `move one block to a more specific \`matches:\`.`,
        );
      }
      credentials = doc.credentials;
      credentialsFromDoc = index + 1;
    }
  });

  return {
    transforms,
    processors,
    guardrails,
    credentials,
    boundDocuments: bound,
    totalDocuments: documents.length,
  };
}

const DEFAULT_PATH = "profile.yaml";

/**
 * Read + parse a profile file from disk into its documents. The effective
 * overlay is resolved later (e.g. in `ProfileHook`), once the connection's
 * identity is known (from the upstream's `initialize` handshake, or an
 * override).
 */
export async function readProfileDocuments(
  path?: string,
): Promise<{ source: string; documents: ProfileDocument[] }> {
  const target = resolve(path ?? process.env.APP_PROFILE ?? DEFAULT_PATH);
  const raw = await readFile(target, "utf8");
  return { source: target, documents: parseProfile(raw, target) };
}
